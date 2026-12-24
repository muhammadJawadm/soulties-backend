# Deploy on one AWS EC2 instance (free tier, single environment)

Target: one Ubuntu server, the API behind nginx with HTTPS, PM2 keeping it alive. One environment only — this *is* the live app,
so treat the database and the secrets accordingly.

## 0. Decide first

| Question | Recommendation |
|---|---|
| **Domain / HTTPS** | Mobile apps (iOS especially) need **HTTPS**. You need a hostname: buy a domain, or use a free subdomain (e.g. DuckDNS `yourapp.duckdns.org`). Point an `A` record at the server's Elastic IP |
| **Database** | **Do not run Postgres on the 1 GB EC2.** Keep using your existing hosted Postgres (the one in your `DATABASE_URL`), or create an RDS free-tier instance. Take a backup before the first `db push` |
| **Instance** | `t3.micro` / `t2.micro` (1 GB RAM), Ubuntu 24.04 LTS, 20-30 GB gp3 disk |
| **One instance only** | Scheduled jobs (daily horoscopes, daily matches) run inside the API — never start two copies |

## 1. AWS console

1. Launch the instance (Ubuntu 24.04, key pair saved safely).
2. **Elastic IP** → allocate and associate it (so the address never changes).
3. **Security group** inbound: `22` from *your IP only*, `80` and `443` from anywhere. **Do not open the app port (4000/4002).**
4. Point your domain's `A` record at the Elastic IP.

## 2. Prepare the server

```bash
ssh -i key.pem ubuntu@<elastic-ip>

# 2 GB swap — a 1 GB server needs it for npm installs and traffic spikes
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab

sudo apt update && sudo apt -y upgrade
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt -y install nodejs git nginx certbot python3-certbot-nginx
sudo npm i -g pm2
node -v    # v22.x
```

## 3. Get the code and configure

```bash
cd ~ && git clone <your-repo-url> app && cd app
git checkout hardening/v1            # or main once merged
npm ci --omit=dev                    # also runs `prisma generate`

cp .env.example .env && chmod 600 .env && nano .env
```

Minimum `.env` (generate every secret fresh; **never reuse local values**):

```ini
NODE_ENV=production
PORT=4000
APP_NAME="Soul Ties"
APP_URL=https://api.yourdomain.com
FRONTEND_URL=https://api.yourdomain.com      # where Stripe sends people after paying (see §7)
TRUST_PROXY=1                                 # behind nginx: records real client IPs in the audit log

DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/DBNAME
JWT_SECRET=<48 random bytes hex>
REFRESH_SECRET=<a different 48 random bytes hex>
MESSAGE_ENCRYPTION_KEY=<32 random bytes base64>     # BACK THIS UP (see §9)

EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_USER=...                # Gmail needs an "app password" (2-step verification on)
EMAIL_PASSWORD=...
EMAIL_FROM="Soul Ties <you@gmail.com>"
SECURITY=TLS

STRIPE_SECRET_KEY=sk_live_...       # sk_test_... while testing
STRIPE_WEBHOOK_SECRET=whsec_...     # from step §7
CLOUDINARY_NAME=...  CLOUDINARY_API_KEY=...  CLOUDINARY_API_SECRET=...
FIREBASE_PROJECT_ID=...  FIREBASE_CLIENT_EMAIL=...  FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"
OPENAI_API_KEY=...                  # optional — without a real key horoscopes use built-in text
GEOCODER_USER_AGENT=SoulTies/1.0 (contact: you@yourdomain.com)
```

Generate secrets on the server:
```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"      # JWT_SECRET, REFRESH_SECRET (run twice)
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"   # MESSAGE_ENCRYPTION_KEY
```
Fix from your current local `.env`: `APP_NAME` still says `island-ride`, `OPENAI_API_KEY` is a placeholder, remove the inline comment after `NODE_ENV`, add `FRONTEND_URL`.
The app prints `[config]` warnings at start-up for any integration that is not configured.

## 4. Database and first start

```bash
# BACK UP the database first if it already contains data.
npx prisma db push                   # creates / updates the tables to match prisma/schema.prisma
npm run seed:essentials              # hobbies/interests, the 3 paid tiers, and the first admin if DEFAULT_ADMIN_* are in .env
npm run seed:content                 # Terms, Privacy Policy, About, onboarding text (edit them later via the admin API) — the app stores need a privacy page

pm2 start ecosystem.config.cjs --env production
pm2 save
pm2 startup                          # run the command it prints, so the app restarts after a reboot
curl http://127.0.0.1:4000/v1/api/health      # {"status":"ok","database":"up",...}
```

First admin: put `DEFAULT_ADMIN_EMAIL` and `DEFAULT_ADMIN_PASSWORD` (12+ chars) in `.env` **before** `seed:essentials`, then delete the password line.
(Or call `POST /v1/api/admin/auth/register` once while no admin exists.)

## 5. nginx + HTTPS

`sudo nano /etc/nginx/sites-available/soulties`:

```nginx
map $http_upgrade $connection_upgrade { default upgrade; '' close; }

server {
    listen 80;
    server_name api.yourdomain.com;
    client_max_body_size 25m;                       # photo / document uploads (limit in the app is 20 MB)

    location / {
        proxy_pass http://127.0.0.1:4000;           # your PORT
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;     # WebSockets for real-time chat
        proxy_set_header Connection $connection_upgrade;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 300s;
    }
}
```
```bash
sudo ln -s /etc/nginx/sites-available/soulties /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d api.yourdomain.com        # free HTTPS certificate, auto-renews
curl https://api.yourdomain.com/v1/api/health
```
Interactive docs: `https://api.yourdomain.com/api-docs` (set `ENABLE_SWAGGER=false` in `.env` if you want to hide them later).

## 6. Firebase (push + Google/Apple sign-in)
Use **one** Firebase project for the server and both mobile apps. The server uses a service-account key (`FIREBASE_*` above). The mobile developers add their
iOS/Android apps to the same project and send each device's FCM token to `POST /users/me/devices`.

## 7. Stripe
1. Dashboard → Developers → Webhooks → **Add endpoint** `https://api.yourdomain.com/v1/api/subscription/webhook`, events:
   `checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.payment_failed`.
2. Copy the signing secret into `STRIPE_WEBHOOK_SECRET`, then `pm2 reload soulties-backend --update-env`.
3. Link the plans to Stripe with one command on the server: `npm run plans:setup` (it also adds the 3 real tiers). If the database has leftover demo plans (Free / Silver / Gold) run `npm run plans:setup -- --remove-legacy` to remove the ones nobody subscribed to. (Alternative: admin `POST /subscription-plan/{id}/sync-stripe` per plan.) Checkout fails with 400 until each plan has a `stripePriceId`.
4. Return page after paying: `FRONTEND_URL/subscription-success` and `/subscription-cancel`. Either host two tiny pages there or tell us your app's deep-link scheme and we change two lines.
5. Test with `sk_test_…` keys and card `4242 4242 4242 4242` before switching to live keys.

## 8. Updating the app later
```bash
cd ~/app && git pull
npm ci --omit=dev
npx prisma db push            # only matters when prisma/schema.prisma changed (back up first)
pm2 reload soulties-backend --update-env
pm2 logs soulties-backend --lines 50
```

## 9. Keeping it healthy
* **Back up** the database (provider snapshots / RDS automated backups) **and `MESSAGE_ENCRYPTION_KEY`** — without the key stored chat messages cannot be read.
* **Uptime monitor:** a free UptimeRobot check on `https://api.yourdomain.com/v1/api/health`.
* **Logs:** `pm2 logs`; install rotation once: `pm2 install pm2-logrotate`.
* **Memory:** PM2 restarts the app above ~450 MB; check with `pm2 monit`. If it restarts often, upgrade to a 2 GB instance.
* **Free-tier limits:** 750 instance-hours a month for the first 12 months, 30 GB disk, ~100 GB outbound traffic — plenty for a small app; check the billing page monthly.
* **Security:** keep SSH limited to your IP, run `sudo apt upgrade` monthly, never commit `.env`, rotate any secret that has been shared.
* **Time zone:** scheduled jobs run at 00:00 / 00:30 in `CRON_TIMEZONE` (default UTC). Set e.g. `CRON_TIMEZONE=Asia/Karachi` if you want local midnight.

## 10. Troubleshooting

| Symptom | Likely cause |
|---|---|
| App exits at start with "Invalid configuration" | A required value in `.env` is missing/weak — the message names it (`DATABASE_URL`, `JWT_SECRET`, `REFRESH_SECRET`, `MESSAGE_ENCRYPTION_KEY`) |
| `502 Bad Gateway` | App not running (`pm2 status`) or nginx `proxy_pass` port ≠ `PORT` |
| Chat connects but never receives events | nginx missing the `Upgrade` headers (§5) |
| No verification emails | Wrong `EMAIL_*`; Gmail needs an app password. The log shows `Email sending failed` |
| Stripe says "Webhook signature failed" | Wrong `STRIPE_WEBHOOK_SECRET` (test vs live) or the URL goes through something that changes the body |
| `health` says `database: down` | `DATABASE_URL` wrong, or the database provider blocks the EC2 IP — allow the Elastic IP |
| `npm ci` killed | Out of memory — make sure the swap file from §2 is active (`free -h`) |
