#!/usr/bin/env bash
# Scarica le novità da GitHub; se ce ne sono, aggiorna e riavvia il bot.
set -euo pipefail
DIR="$1"; USER_NAME="$2"
cd "$DIR"
as_user() { sudo -u "$USER_NAME" -H "$@"; }

as_user git fetch --quiet origin
LOCAL=$(as_user git rev-parse HEAD)
REMOTE=$(as_user git rev-parse '@{u}')
[ "$LOCAL" = "$REMOTE" ] && exit 0

echo "Aggiornamento ${LOCAL:0:7} → ${REMOTE:0:7}"
as_user git merge --ff-only --quiet '@{u}'
as_user npm install --omit=dev --no-audit --no-fund
as_user npm run deploy
systemctl restart endless-bot
echo "Bot aggiornato e riavviato"
