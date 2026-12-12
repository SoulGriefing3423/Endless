#!/usr/bin/env bash
# Installa Endless Bot su un server Ubuntu (es. Oracle Cloud Free) come servizio
# sempre acceso, che si aggiorna da solo da GitHub ogni 5 minuti.
# Uso: curl -fsSL https://raw.githubusercontent.com/SoulGriefing3423/Endless/claude/wonderful-pascal-7cvxmh/deploy/setup.sh | bash
set -euo pipefail

REPO="https://github.com/SoulGriefing3423/Endless.git"
BRANCH="claude/wonderful-pascal-7cvxmh"
DIR="$HOME/endless-bot"
USER_NAME="$(whoami)"

# Sui server piccoli (es. VM.Standard.E2.1.Micro con 1 GB) aggiungo 2 GB di swap.
if [ "$(awk '/MemTotal/ {print int($2/1024)}' /proc/meminfo)" -lt 2000 ] && ! swapon --show | grep -q .; then
  echo "==> Poca RAM: creo 2 GB di swap"
  sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile
  sudo mkswap /swapfile && sudo swapon /swapfile
  echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
fi

echo "==> Installo Node.js 22 e git"
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 20 ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi
sudo apt-get install -y git build-essential

echo "==> Scarico il bot"
if [ -d "$DIR/.git" ]; then
  git -C "$DIR" pull --ff-only
else
  git clone -b "$BRANCH" "$REPO" "$DIR"
fi
cd "$DIR"
npm install --omit=dev --no-audit --no-fund

if [ ! -s .env ] || ! grep -q '^DISCORD_TOKEN=.' .env; then
  echo "==> Configurazione (i valori restano solo su questo server)"
  read -rsp "DISCORD_TOKEN (non viene mostrato): " TOKEN </dev/tty; echo
  read -rp  "CLIENT_ID: " CLIENT </dev/tty
  read -rp  "GUILD_ID: "  GUILD  </dev/tty
  printf 'DISCORD_TOKEN=%s\nCLIENT_ID=%s\nGUILD_ID=%s\n' "$TOKEN" "$CLIENT" "$GUILD" > .env
  chmod 600 .env
fi

echo "==> Creo il servizio (si riavvia da solo se crasha o se il server si riavvia)"
sudo tee /etc/systemd/system/endless-bot.service >/dev/null <<UNIT
[Unit]
Description=Endless Discord Bot
After=network-online.target
Wants=network-online.target

[Service]
User=$USER_NAME
WorkingDirectory=$DIR
ExecStart=$(command -v node) --disable-warning=ExperimentalWarning src/index.js
Restart=always
RestartSec=5
Environment=NODE_ENV=production

[Install]
WantedBy=multi-user.target
UNIT

echo "==> Attivo l'aggiornamento automatico ogni 5 minuti"
sudo tee /etc/systemd/system/endless-bot-update.service >/dev/null <<UNIT
[Unit]
Description=Aggiorna Endless Bot da GitHub

[Service]
Type=oneshot
User=root
ExecStart=/bin/bash $DIR/deploy/update.sh $DIR $USER_NAME
UNIT
sudo tee /etc/systemd/system/endless-bot-update.timer >/dev/null <<UNIT
[Unit]
Description=Controlla aggiornamenti di Endless Bot ogni 5 minuti

[Timer]
OnBootSec=2min
OnUnitActiveSec=5min

[Install]
WantedBy=timers.target
UNIT

sudo systemctl daemon-reload
sudo systemctl enable --now endless-bot.service endless-bot-update.timer

echo
echo "✅ Bot installato e acceso."
npm run --silent invite
echo "   Log in tempo reale:  journalctl -u endless-bot -f"
echo "   Riavvio manuale:     sudo systemctl restart endless-bot"
echo "   Scansione server:    cd ~/endless-bot && npm run scan && cat snapshot/REPORT.md"
