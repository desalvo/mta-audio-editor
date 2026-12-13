#!/usr/bin/env bash
# GitHub Ubuntu VM jobs only. Use the runner's signed Ubuntu mirrors for this
# invocation without modifying the VM or consulting unrelated vendor feeds.
set -euo pipefail
sources=/etc/apt/sources.list.d/ubuntu.sources
if [[ ! -s "$sources" ]]; then
  sources=/etc/apt/sources.list
  if [[ ! -s "$sources" ]] || ! grep -Eq 'ubuntu\.com/|mirror\+file:/etc/apt/apt-mirrors\.txt' "$sources"; then
    echo "Missing Ubuntu archive configuration on the runner" >&2
    exit 2
  fi
fi
exec sudo apt-get -o "Dir::Etc::sourcelist=$sources" -o Dir::Etc::sourceparts=- \
  -o APT::Update::Error-Mode=any -o Acquire::Retries=3 "$@"
