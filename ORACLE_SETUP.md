# One server for the website AND the API (Oracle Always Free, or any Ubuntu 24.04 VPS)

One machine serves the website and the API on the same address, so login cookies work and no Netlify is needed. The same steps work on a paid VPS (Hetzner, DigitalOcean, Contabo): skip step 1's Oracle details and just create an Ubuntu 24.04 server with at least 2 GB RAM.

## 1. Create the server
1. Oracle: sign up at cloud.oracle.com (Always Free; a card is used for verification; the home region cannot be changed).
2. Create a compute instance: **Ubuntu 24.04**, shape **VM.Standard.A1.Flex** (2 OCPU / 12 GB is within the free allowance), or the AMD micro shape if A1 is out of capacity (micro has 1 GB RAM: the build may need `sudo fallocate -l 2G /swapfile` swap first). Download the SSH key.
3. In the instance's network Security List, add **ingress rules for TCP ports 80 and 443** from 0.0.0.0/0.
4. Note the public IP.

## 2. A free name
At duckdns.org create a name such as `mysportified` and point it at the public IP. Your address: `https://mysportified.duckdns.org`.

## 3. Install everything (about 10-15 minutes)
```bash
ssh -i <your-key> ubuntu@<PUBLIC-IP>
curl -O https://raw.githubusercontent.com/starprinze/sportified2.0-php/main/deploy/oracle-setup.sh
bash oracle-setup.sh mysportified.duckdns.org https://github.com/starprinze/sportified2.0-php
```
It installs PHP 8.3, MySQL, Node 22, Caddy (automatic HTTPS), the email worker, the API and the website. Check: open `https://mysportified.duckdns.org` and `https://mysportified.duckdns.org/api/v1/health`. Send me any error text.

## 4. First admin
Register on the site, then on the server:
`cd /var/www/sportified/backend && php artisan sportified:make-admin you@example.com`

## 5. Email and images (later)
Edit `/var/www/sportified/backend/.env`: set `MAIL_*` (a free SMTP like Brevo, port 587; Oracle blocks port 25) and `CLOUDINARY_*`. Then `php artisan config:cache && sudo supervisorctl restart sportified-worker:*`.

## 6. Updating
`bash /var/www/sportified/deploy/update.sh`

## Notes
- Back up the database now and then: `mysqldump sportified > backup.sql`.
- Oracle can reclaim idle Always Free instances; log in occasionally and keep backups elsewhere.
