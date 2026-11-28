# Backend deployment (Laravel API)

## Requirements
PHP 8.3 with: bcmath-free core plus `ctype curl dom fileinfo filter hash iconv intl json libxml mbstring openssl pdo_mysql session sodium tokenizer xml xmlwriter zip`; Composer 2; MySQL 8; a web server whose document root is `backend/public`; HTTPS.

## Steps
```bash
cd backend
composer install --no-dev --optimize-autoloader
cp .env.example .env     # fill in; see ENVIRONMENT_VARIABLES.md
php artisan key:generate
php artisan migrate --force
php artisan config:cache && php artisan route:cache && php artisan event:cache
```
Make `storage/` and `bootstrap/cache/` writable by the web user.

## Queue worker (required for e-mail)
Run continuously under Supervisor/systemd: `php artisan queue:work --tries=3 --max-time=3600`. Restart on every deploy: `php artisan queue:restart`.

## Sanctum, cookies, CORS, CSRF
SPA and API must be same-site (`app.example.com` / `api.example.com`). Set `SANCTUM_STATEFUL_DOMAINS`, `SESSION_DOMAIN=.example.com`, `SESSION_SECURE_COOKIE=true`, `CORS_ALLOWED_ORIGINS=https://app.example.com`. The SPA calls `GET /sanctum/csrf-cookie` before writes.

## Cloudinary
Create an account; set the four `CLOUDINARY_*` variables. Uploads are signed per event folder by the API. Not verified against a live account in this delivery: test one image and one video upload first.

## Cloudflare
Proxy the API host; do not cache `/api/*`; keep "Always use HTTPS" on. Forward the client IP (`CF-Connecting-IP`) and configure Laravel trusted proxies if you rely on per-IP rate limits.

## Health
`GET /api/v1/health` returns `{"status":"ok"}`; Laravel's own `GET /up` checks the framework boots.

## First platform administrator
There is no public bootstrap. Register the account in the app, verify its e-mail, then on the server run:
`php artisan sportified:make-admin you@example.com`
