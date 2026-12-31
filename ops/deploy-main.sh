#!/usr/bin/env bash
set -euo pipefail
umask 077
export GIT_TERMINAL_PROMPT=0
: "${STATE_DIRECTORY:?Run through branch-deploy.service}"
exec 9>"$STATE_DIRECTORY/lock"
flock -n 9 || exit 0

[[ -s .env.docker && "$(git branch --show-current)" == main ]] || {
  echo "Expected main and an existing .env.docker" >&2
  exit 1
}
git fetch --quiet --no-tags https://github.com/oky5710/branch.git refs/heads/main
target=$(git rev-parse FETCH_HEAD)
git merge-base --is-ancestor HEAD "$target" || {
  echo "Local and remote history diverged. Stopping." >&2
  exit 1
}
if [[ -n "$(git status --porcelain --untracked-files=no)" ]]; then
  echo "Tracked files have local edits. Stopping." >&2
  exit 1
fi
if [[ -f "$STATE_DIRECTORY/deployed" && "$(cat "$STATE_DIRECTORY/deployed")" == "$target" && "$(git rev-parse HEAD)" == "$target" ]]; then
  exit 0
fi

compose=(docker compose -p branch --env-file .env.docker -f compose.yaml)
previous=$("${compose[@]}" ps -q app)
[[ -n "$previous" && -n "$("${compose[@]}" ps -q db)" ]] || {
  echo "Expected running branch app and db containers." >&2
  exit 1
}
old_image=$(docker inspect --format '{{.Image}}' "$previous")
# The build can replace the only tag pointing at the running image.
# After an interrupted deployment :local may already point at a different build.
rollback=false
if docker image tag "$old_image" branch-journal:previous; then
  rollback=true
elif docker image inspect "$old_image" >/dev/null 2>&1; then
  echo "Could not preserve the running image. Stopping before build." >&2
  exit 1
else
  echo "Running image unavailable. No automatic rollback for this deployment." >&2
fi
git merge --ff-only "$target"
echo "Building $target"
"${compose[@]}" build app
start_app() {
  "${compose[@]}" up -d --no-deps --no-build --wait --wait-timeout 150 app
}
if ! start_app; then
  # The rollback removes the failed container. Keep its diagnostics on the host only.
  failure_log="$STATE_DIRECTORY/last-app-failure.log"
  {
    echo "Commit $target"
    failed=$("${compose[@]}" ps -aq app)
    if [[ -n "$failed" && "$failed" != "$previous" ]]; then
      docker inspect --format 'status={{.State.Status}} exit={{.State.ExitCode}} oom={{.State.OOMKilled}} error={{.State.Error}} health={{json .State.Health}}' "$failed"
      docker logs --timestamps --tail 80 "$failed"
    else
      echo "No replacement app container found."
    fi
  } > "$failure_log" 2>&1 || echo "Could not collect all app diagnostics." >&2
  echo "Check $failure_log on the server." >&2
  if [[ "$rollback" != true ]]; then
    echo "App failed and no verified rollback image is available." >&2
    exit 1
  fi
  echo "New app failed. Attempting to restore the previous image." >&2
  docker image tag branch-journal:previous branch-journal:local
  start_app
  exit 1
fi
printf '%s\n' "$target" > "$STATE_DIRECTORY/deployed.tmp"
mv "$STATE_DIRECTORY/deployed.tmp" "$STATE_DIRECTORY/deployed"
echo "Deployed $target"
