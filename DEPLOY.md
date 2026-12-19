# Deploying LOOP HUNT on a VPS

Target setup:

- Domain: **aunty.skullivy.xyz**
- Ubuntu/Debian VPS
- Node.js 20.19+ (Node 24 recommended)
- PM2 process manager
- nginx + Certbot (HTTPS / `wss://`)
- Game server on `127.0.0.1:3001`, not publicly exposed
- nginx terminates TLS and proxies HTTP + WebSocket traffic

**Important:** this build is committed as `bd336ea` on branch `v2` and pushed to `origin/v2`. The default branch `main` is still at `37c57a5` (Phase 2 only), so clone or check out **`v2`** explicitly (or copy the working tree directly). See [Transfer the code](#1-transfer-the-code).

---

## 0. Point DNS at the VPS

At your DNS provider, create:

```text
Type: A
Name: aunty
Value: <YOUR_VPS_PUBLIC_IPV4>
TTL: Auto / 300
```

If you also use IPv6, add an `AAAA` record. Do not enable a Cloudflare-style proxy until HTTP-01 certificate issuance is working, unless you know how to complete the challenge through it.

Check after propagation:

```bash
dig +short A aunty.skullivy.xyz
```

Run this on the VPS to see its public IP:

```bash
curl -4s https://ifconfig.me && echo
```

The two values must match.

---

## 1. Transfer the code

### Option A — Git (recommended for updates)

The current code is committed on branch `v2` and pushed to `origin/v2`. On your Windows machine, from `E:\Projects\GitHub\loophunt`:

```powershell
git status
git push origin v2
```

Then on the VPS, clone branch `v2`:

```bash
sudo apt update
sudo apt install -y git curl nginx certbot python3-certbot-nginx ufw

sudo mkdir -p /var/www
sudo git clone -b v2 https://github.com/GihanIT/loophunt.git /var/www/loophunt
sudo chown -R "$USER":"$USER" /var/www/loophunt
cd /var/www/loophunt
```

If the repository is private, configure a deploy key or GitHub token first.

### Option B — Copy the current working tree directly

On Windows PowerShell, from the project root:

```powershell
tar -czf loophunt.tgz --exclude=node_modules --exclude=dist --exclude=test-artifacts --exclude=.git .
scp .\loophunt.tgz root@<YOUR_VPS_IP>:/tmp/
```

On the VPS:

```bash
sudo mkdir -p /var/www/loophunt
sudo tar -xzf /tmp/loophunt.tgz -C /var/www/loophunt
sudo chown -R "$USER":"$USER" /var/www/loophunt
cd /var/www/loophunt
```

For later updates with Option B, repeat the tar/scp/extract, then rebuild and restart.

---

## 2. Install and build

Check versions:

```bash
node -v
npm -v
pm2 -v
```

Node must be **20.19+** (Node 24 recommended). If PM2 is missing:

```bash
sudo npm install -g pm2
```

If Node is too old, install a current LTS from NodeSource, then re-check:

```bash
curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
sudo apt install -y nodejs
node -v
```

Install dependencies and build the client:

```bash
cd /var/www/loophunt
PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm ci
npm run build
```

`npm ci` installs dev dependencies because the production server currently runs TypeScript through `tsx`, and Vite is needed to produce `dist/`. Do not use `npm ci --omit=dev` with the current scripts.

Run the server under PM2:

```bash
cd /var/www/loophunt
pm2 start ecosystem.config.cjs
pm2 save
pm2 status
pm2 logs loophunt --lines 50
```

The committed `ecosystem.config.cjs` sets:

```text
NODE_ENV=production
PORT=3001
HOST=127.0.0.1
```

Verify the app locally:

```bash
curl -sS http://127.0.0.1:3001/health
curl -sS http://127.0.0.1:3001/api/info
```

Expected: JSON responses, not a connection error.

Enable PM2 on boot:

```bash
pm2 startup
# Run the sudo command that pm2 prints, then:
pm2 save
```

---

## 3. Firewall

Allow SSH first — especially if your SSH port is not 22 — then HTTP/HTTPS. Do not expose port 3001.

```bash
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw enable
sudo ufw status
```

If your VPS provider has an external firewall/security group, allow inbound TCP **80** and **443** there too. Keep **3001** closed externally.

---

## 4. nginx reverse proxy

Create a unique upgrade map. The variable name is prefixed to avoid collisions:

```bash
sudo tee /etc/nginx/conf.d/loophunt-upgrade.conf >/dev/null <<'EOF'
map $http_upgrade $loophunt_connection_upgrade {
    default upgrade;
    ''      close;
}
EOF
```

Create the site:

```bash
sudo tee /etc/nginx/sites-available/aunty.skullivy.xyz >/dev/null <<'EOF'
server {
    listen 80;
    listen [::]:80;
    server_name aunty.skullivy.xyz;

    client_max_body_size 1m;

    location / {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $loophunt_connection_upgrade;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        # WebSockets are long-lived; do not cut them off after 60s.
        proxy_read_timeout 3600s;
        proxy_send_timeout 3600s;
    }
}
EOF

sudo ln -sfn /etc/nginx/sites-available/aunty.skullivy.xyz /etc/nginx/sites-enabled/aunty.skullivy.xyz
sudo nginx -t
sudo systemctl reload nginx
```

Test plain HTTP before requesting a certificate:

```bash
curl -sS http://aunty.skullivy.xyz/health
```

If this fails, fix DNS/nginx/UFW first.

---

## 5. HTTPS with Certbot

```bash
sudo certbot --nginx -d aunty.skullivy.xyz
```

Choose the option to redirect HTTP to HTTPS. Certbot edits the nginx server block and installs the certificate.

Verify renewal and nginx:

```bash
sudo certbot renew --dry-run
sudo nginx -t
sudo systemctl reload nginx
```

Certbot’s systemd timer handles renewal automatically.

### Verify HTTPS

```bash
curl -sS https://aunty.skullivy.xyz/health
curl -sS https://aunty.skullivy.xyz/api/info
```

### Verify WebSocket upgrade (wss)

This should return `HTTP/1.1 101 Switching Protocols`. The `curl` command times out by design because WebSocket connections stay open; `--max-time` exits with status 28 after showing the headers.

```bash
curl --http1.1 -i -N --max-time 3 \
  -H 'Connection: Upgrade' \
  -H 'Upgrade: websocket' \
  -H 'Sec-WebSocket-Version: 13' \
  -H 'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==' \
  https://aunty.skullivy.xyz/ws
```

Then open `https://aunty.skullivy.xyz` in two browser windows and create/join a room. In DevTools → Network → WS, the connection should be `wss://aunty.skullivy.xyz/ws` with status **101**.

---

## 6. Updates and restarts

### Deploy a new Git version

From your development machine, commit and push. On the VPS:

```bash
cd /var/www/loophunt
git pull --ff-only
PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm ci
npm run build
pm2 restart loophunt --update-env
pm2 save
curl -sS http://127.0.0.1:3001/health
```

If `ecosystem.config.cjs` itself changed:

```bash
pm2 restart ecosystem.config.cjs --update-env
pm2 save
```

### Restart / inspect

```bash
pm2 status
pm2 restart loophunt
pm2 logs loophunt --lines 100
pm2 flush loophunt
```

Optional log rotation:

```bash
pm2 install pm2-logrotate
```

**Restarting the server drops all active in-memory rooms and matches.** There is no database; room state is intentionally ephemeral.

---

## 7. Troubleshooting

| Symptom | Check |
| --- | --- |
| 502 Bad Gateway | `pm2 status`; `curl http://127.0.0.1:3001/health`; `pm2 logs loophunt` |
| Site works but game cannot connect | Confirm `location /` has `proxy_http_version 1.1`, `Upgrade`, and `Connection $loophunt_connection_upgrade`; check DevTools WS status |
| WebSocket disconnects after ~60 s | Increase `proxy_read_timeout` / `proxy_send_timeout` and reload nginx |
| Certbot validation fails | DNS `A` record must point to this VPS; TCP 80 must be open; remove a temporary proxy/CDN; check `curl http://aunty.skullivy.xyz/.well-known/acme-challenge/...` |
| Cloudflare in front | Use SSL mode **Full (strict)**, enable WebSockets, and temporarily switch the DNS record to DNS-only while issuing the certificate if HTTP-01 fails |
| Build killed / out of memory | Add swap or build locally and copy `dist/`; retry `npm run build` |
| Port in use | `sudo ss -ltnp | grep ':3001'` |
| nginx config error | `sudo nginx -t`, then `sudo tail -n 100 /var/log/nginx/error.log` |

---

## 8. Security notes

- Keep the Node server bound to `127.0.0.1`; nginx is the only public entry point.
- The PM2 config does **not** set `LOOPHUNT_TEST_HOOKS` or `LOOPHUNT_MATCH_MS`; keep it that way in production.
- Prefer running the game under a dedicated non-root user for long-term hosting. The commands above work as root or a sudo-capable deploy user; if you use a dedicated user, run PM2 as that user and install its startup unit accordingly.
- This is a plain WebSocket game server without accounts or a database. TLS is provided by nginx. If you plan public traffic, add rate limiting, monitoring and a reverse-proxy request cap.
- Back up source and configuration, not game state (there is none).
