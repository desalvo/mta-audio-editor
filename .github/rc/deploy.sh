#!/usr/bin/env bash
# Runs only on a fresh isolated GitHub VM. No external Docker or Kubernetes context.
set -euo pipefail
[[ ${GITHUB_ACTIONS:-} == true && ${RUNNER_ENVIRONMENT:-} == github-hosted && $GITHUB_REPOSITORY == desalvo/mta-audio-editor ]]
unset DOCKER_HOST DOCKER_CONTEXT KUBECONFIG CONTAINER_HOST
target=$1
case "$target" in
  docker|kubernetes) engine=(docker) ;;
  podman) engine=(sudo podman) ;;
  *) exit 2 ;;
esac
export PORT=18233
image=docker.io/library/mta-rc:"$GITHUB_SHA"
name=mta-rc-probe
base=docker.io/desalvo/mta-audio-editor@sha256:3c5c73fdfb64f59b60cd4201a567aa107ad484740092851a6ee39ad9a80058fe
echo "target=$target revision=$GITHUB_SHA base=$base"
"${engine[@]}" --version
# Replace the complete application tree over the released runtime, retaining its
# native libraries, command, entrypoint, privileges and health check.
shared=$(grep -o 'MTA_SHARED_MEDIA_DIR=[^ ]*' Dockerfile)
[[ $shared == MTA_SHARED_MEDIA_DIR=/data/projects/.shared-media ]]
grep -qF 'MTA_SHARED_MEDIA_DIR: /data/projects/.shared-media' docker-compose.yml
cat > "$RUNNER_TEMP/Containerfile" <<EOF
FROM $base
USER root
RUN rm -rf /app/app
COPY --chown=10001:10001 app/ /app/app/
RUN chmod 755 /app/app/ace_step_http_worker.py
USER 10001:10001
ENV MTA_BUILD_ID=$GITHUB_RUN_ID $shared
LABEL org.opencontainers.image.revision=$GITHUB_SHA
EOF
"${engine[@]}" build -t "$image" -f "$RUNNER_TEMP/Containerfile" .
"${engine[@]}" image inspect --format 'image={{.Id}}' "$image"
MTA_ADMIN_PASSWORD=$(python3 -c 'import secrets;print(secrets.token_hex(24))')
export MTA_ADMIN_PASSWORD
echo "::add-mask::$MTA_ADMIN_PASSWORD"
umask 077
probe() { python3 .github/rc/probe.py "$1"; }
if [[ $target != kubernetes ]]; then
  directory=$RUNNER_TEMP/mta-data
  mkdir "$directory"
  sudo chown 10001:10001 "$directory"
  printf 'MTA_ADMIN_PASSWORD=%s\n' "$MTA_ADMIN_PASSWORD" > "$RUNNER_TEMP/rc-env"
  start_editor() {
    "${engine[@]}" run -d --name "$name" --env-file "$RUNNER_TEMP/rc-env" \
      --read-only --tmpfs /tmp:rw,mode=1777 --cap-drop=ALL --security-opt=no-new-privileges \
      -p "127.0.0.1:$PORT:8080" -v "$directory:/data/projects" \
      -e MTA_ADMIN_EMAIL=admin@example.invalid -e MTA_AI_EXECUTION_MODE=pull \
      -e MTA_DEMUCS_MODEL_AUTO_UPDATE=false -e MTA_UVR_KARA2_AUTO_REPAIR=0 "$image"
    test "$("${engine[@]}" exec "$name" id -u)" = 10001
  }
  cleanup() {
    if [[ $? != 0 ]]; then "${engine[@]}" logs --tail 40 "$name" || true; fi
    "${engine[@]}" rm -f "$name" || true
    rm -f "$RUNNER_TEMP/rc-env"
  }
  trap cleanup EXIT
  start_editor
  probe create
  "${engine[@]}" kill "$name"
  "${engine[@]}" rm "$name"
  start_editor
  probe recover
else
  curl -fsSL --retry 3 'https://github.com/k3s-io/k3s/releases/download/v1.37.3%2Bk3s1/k3s' -o "$RUNNER_TEMP/k3s"
  echo "08ff1663d3e1aa392785c3d8928a33b296ccb6753037e00b490ce35a9810ec3c  $RUNNER_TEMP/k3s" | sha256sum -c
  sudo install -m755 "$RUNNER_TEMP/k3s" /usr/local/bin/k3s
  sudo systemd-run --unit=mta-rc-k3s --property=Delegate=yes /usr/local/bin/k3s server --docker --disable=servicelb
  k() { sudo /usr/local/bin/k3s kubectl --kubeconfig=/etc/rancher/k3s/k3s.yaml "$@"; }
  ns=mta-audio-editor
  inspect_cluster() {
    if [[ $? != 0 ]]; then
      k get pods -A -o wide || true
      k -n "$ns" get events | tail -25 || true
      k -n "$ns" logs deployment/mta-audio-editor --tail=45 || true
    fi
    if [[ -n ${forward:-} ]]; then sudo kill "$forward" || true; fi
    sudo systemctl stop mta-rc-k3s || true
  }
  trap inspect_cluster EXIT
  for i in {1..120}; do k get node -o name 2>/dev/null | grep -q node/ && break; sleep 2; done
  k version
  k wait node --all --for=condition=Ready --timeout=180s
  k apply -f k8s/base/namespace.yaml
  printf '%s' "$MTA_ADMIN_PASSWORD" | k -n "$ns" create secret generic mta-audio-editor-auth \
     --from-literal=username=admin --from-literal=email=admin@example.invalid --from-file=password=/dev/stdin
  /usr/bin/python3 .github/rc/manifests.py "$image" > "$RUNNER_TEMP/objects.json"
  sha256sum "$RUNNER_TEMP/objects.json"
  k apply -f "$RUNNER_TEMP/objects.json"
  k -n "$ns" rollout status deployment/mta-audio-editor --timeout=300s
  for i in {1..100}; do k -n kube-system get service traefik >/dev/null 2>&1 && break; sleep 2; done
  k -n kube-system rollout status deployment/traefik --timeout=240s
  k -n kube-system port-forward service/traefik "$PORT:80" &
  forward=$!
  identity() {
    k -n "$ns" get pod -l app=mta-audio-editor -o jsonpath='{.items[0].metadata.uid}'
  }
  old=$(identity)
  k -n "$ns" get pvc,ingress,pods -o wide
  probe create
  k -n "$ns" delete pod -l app=mta-audio-editor --wait=true
  k -n "$ns" rollout status deployment/mta-audio-editor --timeout=240s
  new=$(identity)
  [[ -n $new && -n $old && $old != "$new" ]]
  echo "replacement $old -> $new"
  k -n "$ns" get pods -o jsonpath='{.items[0].status.containerStatuses[0].imageID}'
  echo
  probe recover
fi
echo "G5 passed: $target $GITHUB_SHA"
