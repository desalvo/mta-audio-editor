#!/usr/bin/env bash
# Retry rate-limited dependency resolution only. Preserve compiler diagnostics and exit status.
set -euo pipefail
log=$(mktemp)
trap 'rm -f "$log"' EXIT
for delay in 30 90 180 0; do
  if gradle -p mobile/android --max-workers=2 "$@" --stacktrace 2>&1 | tee "$log"; then
    exit 0
  else
    status=$?
  fi
  if [[ "$delay" == 0 ]] || ! grep -Eq 'Received status code 429 from server|HTTP (error )?429([ :]|$)' "$log"; then
    exit "$status"
  fi
  echo "Android dependency repository returned HTTP 429. Retrying in ${delay}s."
  sleep "$delay"
done
