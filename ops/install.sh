#!/usr/bin/env bash
set -euo pipefail
cd /srv/sites/branch
[[ $EUID == 0 && -s .env.docker && "$(git branch --show-current)" == main ]] || {
  echo "Run as root in the existing Branch deployment on main." >&2
  exit 1
}
docker compose --env-file .env.docker config -q
read -r type key _ < ops/branch-deploy.pub
[[ "$type" == ssh-ed25519 && "$key" =~ ^[A-Za-z0-9+/]+=*$ ]]
ssh-keygen -lf ops/branch-deploy.pub
install -m 0755 ops/deploy-main.sh /usr/local/sbin/branch-deploy
install -m 0755 ops/trigger.sh /usr/local/sbin/branch-trigger
install -m 0644 ops/branch-deploy.service /etc/systemd/system/
systemctl daemon-reload
install -d -m 0700 /root/.ssh
auth=/root/.ssh/authorized_keys
touch "$auth"
chmod 0600 "$auth"
entry="restrict,command=\"/usr/local/sbin/branch-trigger\" $type $key branch-production"
if ! grep -Fqx "$entry" "$auth"; then
  printf '\n%s\n' "$entry" >> "$auth"
fi
systemctl start --no-block branch-deploy.service
echo 'Follow deployment: journalctl -u branch-deploy.service -f'
