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
git merge --ff-only "$target"
echo "Building $target"
"${compose[@]}" build app
docker image tag "$old_image" branch-journal:previous
start_app() {
  "${compose[@]}" up -d --no-deps --no-build --wait --wait-timeout 150 app
}
if ! start_app; then
  echo "New app failed. Attempting to restore the previous image." >&2
  docker image tag branch-journal:previous branch-journal:local
  start_app
  exit 1
fi
printf '%s\n' "$target" > "$STATE_DIRECTORY/deployed.tmp"
mv "$STATE_DIRECTORY/deployed.tmp" "$STATE_DIRECTORY/deployed"
echo "Deployed $target"
