#!/bin/sh
set -eu
umask 077
cd "$(dirname "$0")"
if [ -e .env.docker ]; then
  echo '기존 .env.docker를 유지합니다.'
  exit 0
fi
db=$(openssl rand -hex 32)
admin=$(openssl rand -hex 24)
set -C
printf 'BRANCH_DB_PASSWORD=%s\nBRANCH_ADMIN_PASSWORD=%s\nBRANCH_PORT=3000\nBRANCH_PROXY_NETWORK=branch_proxy\nBRANCH_PROXY_EXTERNAL=false\n' "$db" "$admin" > .env.docker
echo '서버용 비밀번호를 .env.docker에 저장했습니다.'
