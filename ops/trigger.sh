#!/usr/bin/env bash
set -euo pipefail
[[ ${SSH_ORIGINAL_COMMAND:-} =~ ^deploy\ [0-9a-f]{40}$ ]] || exit 2
systemctl start branch-deploy.service
echo "Deployed main: $(cat /var/lib/branch-deploy/deployed)"
