#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
target="${1:-root@139.162.121.73}"
case "$target" in -*) exit 2;; esac
COPYFILE_DISABLE=1 tar -czf - .dockerignore Dockerfile compose.yaml docker-init.sh package.json package-lock.json tsconfig.json src prisma public docs/docker.md |
ssh -o StrictHostKeyChecking=yes "$target" '
  set -eu
  umask 077
  docker compose version
  docker info >/dev/null
  command -v openssl >/dev/null
  if [ -e /opt/branch-journal ] || [ -L /opt/branch-journal ]; then
    echo "기존 /opt/branch-journal 경로가 있어 중단했습니다." >&2
    exit 1
  fi
  if docker volume inspect branch-journal_pgdata >/dev/null 2>&1 || docker image inspect branch-journal:local >/dev/null 2>&1; then
    echo "기존 Branch 리소스를 확인하세요." >&2
    exit 1
  fi
  port=3000
  while [ -n "$(ss -H -ltn "sport = :$port")" ]; do
    port=$((port+1))
    [ "$port" -lt 3100 ] || exit 1
  done
  mkdir /opt/branch-journal
  cd /opt/branch-journal
  tar -xzf -
  sh docker-init.sh
  sed -i "s/^BRANCH_PORT=.*/BRANCH_PORT=$port/" .env.docker
  docker compose --env-file .env.docker up -d --build --wait
  docker compose --env-file .env.docker ps
  echo "서버 내부 주소 http://127.0.0.1:$port/admin"
  echo "Mac에서 실행할 명령: ssh -N -L 13000:127.0.0.1:$port root@139.162.121.73"
  echo "관리자 비밀번호는 /opt/branch-journal/.env.docker 의 BRANCH_ADMIN_PASSWORD입니다."
'
