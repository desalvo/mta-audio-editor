#!/usr/bin/env bash
# Fresh, private VM disks. Guest SSH and the authority only bind to host loopback.
set -euo pipefail
[[ ${GITHUB_ACTIONS:-} == true && ${RUNNER_ENVIRONMENT:-} == github-hosted && $GITHUB_REPOSITORY == desalvo/mta-audio-editor ]]
umask 077
export LAB="$RUNNER_TEMP/hosts"
mkdir "$LAB"
export MTA_DATA_DIR="$LAB/default" MTA_AI_JOB_STATE_DIR="$LAB/default/.ai-jobs"
export MTA_DEMUCS_MODEL_AUTO_UPDATE=false MTA_UVR_KARA2_AUTO_REPAIR=0
export PYTHONPATH="$PWD:$PWD/tests"
echo "source=$GITHUB_SHA"
qemu-system-x86_64 --version
uname -sr
cd "$LAB"
ssh-keygen -q -t ed25519 -N '' -f id
printf '#cloud-config\nssh_authorized_keys:\n  - %s\n' "$(cat id.pub)" >user-data
base=https://cloud-images.ubuntu.com/noble/current
img=noble-server-cloudimg-amd64.img
curl -fsSL --retry 4 "$base/SHA256SUMS" -o sums
curl -fsSL --retry 4 "$base/$img" -o "$img"
awk -v name="$img" '$2 == ("*"name) || $2 == name {print $1, " "name}' sums > check
sha256sum -c check
cat check
if [[ -c /dev/kvm ]]; then sudo setfacl -m "u:$USER:rw" /dev/kvm; fi
for node in 1 2; do
  printf 'instance-id: mta-%s\nlocal-hostname: mta-%s\n' "$node" "$node" >meta-data
  cloud-localds "seed$node.img" user-data meta-data
  qemu-img create -f qcow2 -F qcow2 -b "$img" "disk$node.img" 10G
done
cd "$GITHUB_WORKSPACE"
/usr/bin/python3 -m venv "$LAB/venv"
"$LAB/venv/bin/python" -m pip install -q -r requirements.txt pytest httpx
"$LAB/venv/bin/python" -V
# Dependencies and application files are copied once, never mounted or synced back.
tar cf "$LAB/software.tar" --exclude='__pycache__' app -C .github/rc/hosts node.py -C "$LAB" venv
"$LAB/venv/bin/python" -m pytest -q -s .github/rc/hosts/accept.py --tb=short --junitxml="$LAB/hosts.xml"
"$LAB/venv/bin/python" - "$LAB/hosts.xml" <<'PY'
import sys
import xml.etree.ElementTree as ET
tests = ET.parse(sys.argv[1]).findall(".//testcase")
assert len(tests) == 2 and not any(t.find(tag) is not None for t in tests for tag in ("skipped", "failure", "error"))
print("B6 C6 independent hosts verified")
PY
