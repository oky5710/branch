#!/usr/bin/env bash
set -eu
root=$PWD
d=$(mktemp -d)
trap 'rm -rf "$d"' EXIT
cd "$d"
mkdir bin state
export STATE_DIRECTORY="$d/state" PATH="$d/bin:$PATH"
printf '#!/bin/sh\nexit 0\n' > bin/flock
cat > bin/docker <<'INNER'
#!/bin/bash
echo "$*" >> "$STATE_DIRECTORY/calls"
case "$*" in
 *'ps -q '*) echo container;;
 *'ps -aq app') echo replacement;;
 'logs --timestamps --tail 80 replacement') echo 'startup failure' >&2; exit 1;;
 inspect*) echo old;;
 "image tag old branch-journal:previous"|"image inspect old")
   if [ -f "$STATE_DIRECTORY/missing" ]; then exit 1; fi;;
 *'up -d'*) if [ -f "$STATE_DIRECTORY/fail" ]; then mv "$STATE_DIRECTORY/fail" "$STATE_DIRECTORY/failed"; exit 1; fi;;
esac
INNER
chmod +x bin/*
git init -q -b main remote
git -C remote -c user.name=test -c user.email=test@localhost commit --allow-empty -qm first
git clone -q remote work
cd work
git config url."$d/remote".insteadOf https://github.com/oky5710/branch.git
echo test > .env.docker
run_deploy(){ bash "$root/ops/deploy-main.sh"; }
run_deploy
test "$(grep -n 'tag old ' ../state/calls | cut -d: -f1)" -lt "$(grep -n 'build app$' ../state/calls | cut -d: -f1)"
run_deploy
test "$(grep -c 'build app$' ../state/calls)" = 1
git -C ../remote -c user.name=test -c user.email=test@localhost commit --allow-empty -qm next
touch ../state/fail
if run_deploy; then exit 1; fi
grep -q 'startup failure' ../state/last-app-failure.log
test "$(grep -n 'logs --timestamps' ../state/calls | cut -d: -f1)" -lt "$(grep -n 'tag branch-journal:previous branch-journal:local' ../state/calls | cut -d: -f1)"
run_deploy
test "$(cat ../state/deployed)" = "$(git -C ../remote rev-parse HEAD)"
git -C ../remote -c user.name=test -c user.email=test@localhost commit --allow-empty -qm missing
touch ../state/missing ../state/fail
: > ../state/calls
if run_deploy; then exit 1; fi
if grep -q 'tag branch-journal:previous branch-journal:local' ../state/calls; then exit 1; fi
run_deploy
test "$(cat ../state/deployed)" = "$(git -C ../remote rev-parse HEAD)"
echo PASS
