# Free API server on Oracle Cloud (step by step)

Layout: the website lives on Netlify; the API lives on an Oracle server. Netlify forwards `/api/*` and `/sanctum/*` to the server, so the browser sees ONE address and login cookies work without owning a domain.

## 1. Oracle account and server
1. Sign up at cloud.oracle.com (Always Free; a card is used for verification). Choose a home region carefully: it cannot be changed.
2. Create a compute instance: image **Ubuntu 24.04**, shape **VM.Standard.A1.Flex** (Ampere, 2 OCPU / 12 GB is within the free allowance) or the AMD micro shape if A1 is out of capacity. Download the SSH key it offers.
3. In the instance's network settings, open **ingress ports 80 and 443** (Security List) from 0.0.0.0/0.
4. Note the public IP address.

## 2. A free name for the server
Sign in at duckdns.org, create a name such as `mysportified`, and point it at the public IP. The API address becomes `mysportified.duckdns.org`.

## 3. Netlify site address
Decide the site name (e.g. `mysportified`), giving `https://mysportified.netlify.app`. (I create the site; tell me the name you want.)

## 4. Run the installer
```bash
ssh -i <your-key> ubuntu@<PUBLIC-IP>
curl -O https://raw.githubusercontent.com/starprinze/sportified2.0-php/main/deploy/oracle-setup.sh
bash oracle-setup.sh mysportified.duckdns.org https://mysportified.netlify.app https://github.com/starprinze/sportified2.0-php
```
It installs PHP 8.3, MySQL, Caddy (automatic HTTPS), the queue worker, and the API. Takes about 10 minutes. If the repo is private, clone it yourself first. Check it: `curl https://mysportified.duckdns.org/api/v1/health` should print `{"status":"ok"}`. Send me any error text.

## 5. Connect the website
Send me the two addresses. I will add to `netlify.toml`, above the SPA rule:
```toml
[[redirects]]
  from = "/api/*"
  to = "https://mysportified.duckdns.org/api/:splat"
  status = 200
  force = true
[[redirects]]
  from = "/sanctum/*"
  to = "https://mysportified.duckdns.org/sanctum/:splat"
  status = 200
  force = true
```
and set `apiUrl: "same-origin"` in `config.js`, then deploy.

## 6. First admin, mail, images
- Register on the site, then on the server: `cd /var/www/sportified/backend && php artisan sportified:make-admin you@example.com`.
- Email: set `MAIL_*` in `backend/.env` (a free SMTP such as Brevo works), then `php artisan config:cache && sudo supervisorctl restart sportified-worker:*`.
- Images: set `CLOUDINARY_*` the same way.

## Notes
- Oracle can reclaim idle Always Free instances; keep backups of the database (`mysqldump sportified > backup.sql`).
- Mail on port 25 is blocked by Oracle; use an SMTP service on 587.
