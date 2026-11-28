#!/usr/bin/env bash
# SPORTIFIED API on a fresh Ubuntu 24.04 server (Oracle Always Free works). Run as a normal user with sudo:
#   bash oracle-setup.sh mysportified.duckdns.org https://github.com/starprinze/sportified2.0-php
# One server serves BOTH the website and the API on the same address, so login cookies just work.
# Not tested end to end by the author: read it first, and send me any error text.
set -euo pipefail
API_HOST="${1:?Host name of this server, e.g. mysportified.duckdns.org}"
REPO="${2:?git repo URL}"
SITE_URL="https://${API_HOST}"
SITE_HOST="${API_HOST}"
APP_DIR=/var/www/sportified

sudo apt-get update
sudo apt-get install -y software-properties-common curl unzip git supervisor mysql-server \
  php8.3-cli php8.3-fpm php8.3-mysql php8.3-mbstring php8.3-xml php8.3-curl php8.3-zip php8.3-intl php8.3-bcmath php8.3-gd
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash - && sudo apt-get install -y nodejs
curl -sS https://getcomposer.org/installer | sudo php -- --install-dir=/usr/local/bin --filename=composer
sudo apt-get install -y debian-keyring debian-archive-keyring apt-transport-https
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list >/dev/null
sudo apt-get update && sudo apt-get install -y caddy

DB_PASS="$(openssl rand -hex 16)"
sudo mysql -e "CREATE DATABASE IF NOT EXISTS sportified CHARACTER SET utf8mb4; CREATE USER IF NOT EXISTS 'sportified'@'localhost' IDENTIFIED BY '${DB_PASS}'; GRANT ALL ON sportified.* TO 'sportified'@'localhost'; SET GLOBAL log_bin_trust_function_creators=1;"
echo "SET GLOBAL log_bin_trust_function_creators=1;" | sudo tee /etc/mysql/conf.d/sportified.cnf >/dev/null
printf '[mysqld]\nlog_bin_trust_function_creators=1\n' | sudo tee /etc/mysql/conf.d/sportified.cnf >/dev/null

sudo mkdir -p "$APP_DIR" && sudo chown "$USER":www-data "$APP_DIR"
[ -d "$APP_DIR/.git" ] || git clone "$REPO" "$APP_DIR"
cd "$APP_DIR/backend"
composer install --no-dev --optimize-autoloader --no-interaction
[ -f .env ] || cp .env.example .env
setenv() { grep -q "^$1=" .env && sed -i "s|^$1=.*|$1=$2|" .env || echo "$1=$2" >> .env; }
setenv APP_ENV production; setenv APP_DEBUG false; setenv APP_URL "https://${API_HOST}"
setenv DB_CONNECTION mysql; setenv DB_HOST 127.0.0.1; setenv DB_PORT 3306; setenv DB_DATABASE sportified
setenv DB_USERNAME sportified; setenv DB_PASSWORD "${DB_PASS}"
setenv FRONTEND_URL "${SITE_URL}"; setenv CORS_ALLOWED_ORIGINS "${SITE_URL}"
setenv SANCTUM_STATEFUL_DOMAINS "${SITE_HOST}"; setenv SESSION_DOMAIN null
setenv SESSION_SECURE_COOKIE true; setenv SESSION_SAME_SITE lax
setenv SESSION_DRIVER database; setenv QUEUE_CONNECTION database; setenv CACHE_STORE database
grep -q "^APP_KEY=base64" .env || php artisan key:generate --force
php artisan migrate --force
sudo chown -R www-data:www-data storage bootstrap/cache && sudo chmod -R ug+rwX storage bootstrap/cache
php artisan config:cache && php artisan route:cache && php artisan event:cache

# Website: built on this server, API address = same origin.
cd "$APP_DIR"
npm ci
env -u VITE_API_URL npm run build
sed -i 's#apiUrl: ""#apiUrl: "same-origin"#' dist/config.js

sudo tee /etc/supervisor/conf.d/sportified-worker.conf >/dev/null <<CONF
[program:sportified-worker]
command=php ${APP_DIR}/backend/artisan queue:work --tries=3 --max-time=3600
autostart=true
autorestart=true
user=www-data
stdout_logfile=/var/log/sportified-worker.log
CONF
sudo supervisorctl reread && sudo supervisorctl update

sudo tee /etc/caddy/Caddyfile >/dev/null <<CONF
${API_HOST} {
    encode gzip
    header {
        X-Content-Type-Options nosniff
        X-Frame-Options DENY
        Referrer-Policy strict-origin-when-cross-origin
        Strict-Transport-Security "max-age=31536000; includeSubDomains"
    }
    @api path /api/* /sanctum/* /up
    handle @api {
        root * ${APP_DIR}/backend/public
        php_fastcgi unix//run/php/php8.3-fpm.sock
    }
    handle {
        root * ${APP_DIR}/dist
        @config path /config.js
        header @config Cache-Control no-store
        try_files {path} /index.html
        file_server
    }
}
CONF
sudo chmod -R o+rX "$APP_DIR/dist"
sudo systemctl reload caddy
# Oracle also blocks ports at the instance firewall: open 80 and 443 in the cloud console AND here.
sudo iptables -I INPUT -p tcp --dport 80 -j ACCEPT; sudo iptables -I INPUT -p tcp --dport 443 -j ACCEPT
echo "Done. Open https://${API_HOST}  and test: curl https://${API_HOST}/api/v1/health"
echo "Create admin: cd ${APP_DIR}/backend && php artisan sportified:make-admin you@example.com"
