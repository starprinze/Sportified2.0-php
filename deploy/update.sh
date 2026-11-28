#!/usr/bin/env bash
# Update a running server to the latest code on GitHub. Run on the server: bash /var/www/sportified/deploy/update.sh
set -euo pipefail
cd /var/www/sportified && git pull --ff-only
cd backend && composer install --no-dev --optimize-autoloader --no-interaction
php artisan migrate --force && php artisan config:cache && php artisan route:cache && php artisan event:cache
sudo supervisorctl restart sportified-worker:*
cd .. && npm ci && env -u VITE_API_URL npm run build && sed -i 's#apiUrl: ""#apiUrl: "same-origin"#' dist/config.js
echo "Updated."
