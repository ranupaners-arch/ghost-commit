# Deploy on a VPS

Requirements: Node.js 20+, `kiro-cli` installed for the service user, a domain pointing at the VPS.

```bash
sudo useradd --system --create-home ghost
sudo git clone <repo-url> /opt/ghost-commit && cd /opt/ghost-commit
sudo chown -R ghost: /opt/ghost-commit
sudo -u ghost npm ci && sudo -u ghost npm run build
sudo -u ghost kiro-cli login        # once, so the service can reach the Kiro agent
```

Copy the GitHub App private key (.pem) to `/etc/ghost-commit.pem`, then create `/etc/ghost-commit.env` (mode 600):

```
APP_ID=...
PRIVATE_KEY_PATH=/etc/ghost-commit.pem   # chmod 600, readable by the ghost user
WEBHOOK_SECRET=...
PUBLIC_URL=https://ghost.example.com
PORT=3000
HOST=127.0.0.1
# KIRO_CLI_PATH=/home/ghost/.local/bin/kiro-cli   # if kiro-cli is not on the service PATH
```

Start it:

```bash
sudo cp deploy/ghost-commit.service /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now ghost-commit
curl http://127.0.0.1:3000/api/health
```

Put a reverse proxy in front for HTTPS: `deploy/nginx-ghost-commit.conf` (nginx) or `deploy/Caddyfile` (Caddy, only if nothing else uses ports 80/443). Then set the GitHub App's webhook URL to `https://ghost.example.com/api/webhook` (same secret as `WEBHOOK_SECRET`) and install the App on a repo.

Logs: `journalctl -u ghost-commit -f`. Updates: `git pull && npm ci && npm run build && sudo systemctl restart ghost-commit`.

The story cache lives in memory, so a restart forgets which SHAs were already narrated.
