#!/usr/bin/env python3
"""Retain the newest 20 native package versions per format/architecture.

Uses distro-native Debian and RPM version comparison, never lexical ordering.
"""
import argparse
from functools import cmp_to_key
from pathlib import Path
import shutil
import subprocess


def run(*args):
    return subprocess.check_output(args, text=True).strip()


def deb_info(path):
    return (run('dpkg-deb', '-f', str(path), 'Package'),
            run('dpkg-deb', '-f', str(path), 'Architecture'),
            run('dpkg-deb', '-f', str(path), 'Version'))


def rpm_info(path):
    values = run('rpm', '-qp', '--qf', '%{NAME}\n%{ARCH}\n%{EPOCHNUM}\n%{VERSION}\n%{RELEASE}\n', str(path)).splitlines()
    if len(values) != 5:
        raise ValueError(f'Invalid RPM identity: {path}')
    return values[0], values[1], (values[2], values[3], values[4])


def compare_deb(a, b):
    if subprocess.run(['dpkg', '--compare-versions', a, 'gt', b], check=False).returncode == 0:
        return 1
    if subprocess.run(['dpkg', '--compare-versions', a, 'lt', b], check=False).returncode == 0:
        return -1
    return 0


def compare_rpm(a, b):
    import rpm  # Requires python3-rpm on the publisher, checked in CI.
    return rpm.labelCompare(a, b)


def retain(directory, extension, inspect, compare, limit=20, dry_run=False):
    groups = {}
    for file in directory.glob(f'*{extension}'):
        name, arch, version = inspect(file)
        if name != 'mta-audio-editor-server':
            raise ValueError(f'Refusing unexpected package: {file}')
        groups.setdefault((name, arch), []).append((version, file))
    for identity, packages in groups.items():
        versions = sorted({version for version, _ in packages}, key=cmp_to_key(compare), reverse=True)
        keep = versions[:limit]
        for version, file in packages:
            if version not in keep:
                print(f'{"WOULD REMOVE" if dry_run else "REMOVE"}: {file} ({identity}, {version})')
                if not dry_run:
                    file.unlink()
    return groups


def stage_early_apt(directory, pool, run_id='', budget=800_000_000):
    """Copy the most recent DEBs into an empty Early pool before generating Packages."""
    if pool.parts[-3:] != ('apt', 'early', 'pool') or pool.is_symlink() or any(pool.iterdir()):
        raise ValueError('Expected an empty Early APT staging pool')
    candidates = []
    identities = set()
    for path in sorted(directory.glob('*.deb')):
        if path.is_symlink() or not path.is_file() or path.stat().st_size == 0:
            raise ValueError('Unsafe DEB source')
        name, arch, version = deb_info(path)
        if name != 'mta-audio-editor-server' or (arch, version) in identities:
            raise ValueError('Unexpected or duplicate DEB identity')
        identities.add((arch, version))
        candidates.append((version, arch, path, path.stat().st_size))
    if not candidates:
        raise ValueError('Missing server DEBs')
    order = cmp_to_key(compare_deb)
    candidates.sort(key=lambda row: order(row[0]), reverse=True)
    # Reserve the current version of every architecture before considering history.
    latest = {}
    for row in candidates:
        latest.setdefault(row[1], row)
    if run_id and not any(f'.r{run_id}.a' in row[0] for row in latest.values()):
        raise ValueError('Current matrix DEB is not the newest version')
    keep = list(latest.values())
    used = sum(row[3] for row in keep)
    if used > budget:
        raise ValueError('Latest server DEBs exceed the Early Pages budget')
    for row in candidates:
        if row == latest[row[1]]:
            continue
        if used + row[3] > budget:
            break
        keep.append(row)
        used += row[3]
    for _, _, path, _ in keep:
        with path.open('rb') as source, (pool / path.name).open('xb') as dest:
            shutil.copyfileobj(source, dest)
    if sum(p.stat().st_size for p in pool.glob('*.deb')) != used:
        raise ValueError('Staged DEB size changed during copy')
    print(f'Early APT payload {used}/{budget} bytes, kept {len(keep)}/{len(candidates)} DEBs')


def main():
    p = argparse.ArgumentParser()
    p.add_argument('directory', type=Path)
    p.add_argument('--limit', type=int, default=20)
    p.add_argument('--dry-run', action='store_true')
    p.add_argument('--stage-early-apt', type=Path, help='Copy Early DEBs only, within the Pages budget')
    p.add_argument('--matrix-run', default='')
    args = p.parse_args()
    if args.stage_early_apt:
        if args.dry_run:
            p.error('Staging cannot be combined with --dry-run')
        stage_early_apt(args.directory, args.stage_early_apt, args.matrix_run)
        return
    if args.matrix_run:
        p.error('--matrix-run requires --stage-early-apt')
    if not 1 <= args.limit <= 100:
        p.error('Retention must be between 1 and 100 versions')
    retain(args.directory, '.deb', deb_info, compare_deb, args.limit, args.dry_run)
    for target in ('el9', 'el10'):
        retain(args.directory / 'rpm' / target, '.rpm', rpm_info, compare_rpm, args.limit, args.dry_run)


if __name__ == '__main__':
    main()
