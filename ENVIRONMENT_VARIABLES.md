# Environment variables

## Frontend (build time and runtime)
The browser bundle is public. Never put secrets in it.

| Name | Where | Purpose |
|---|---|---|
| `apiUrl` in `public/config.js` (deployed as `/config.js`) | runtime, preferred | Origin of the API, no trailing slash, e.g. `https://api.example.com`. Edit on the host; no rebuild. |
| `VITE_API_URL` | build time, optional | Same value baked into the bundle. Leave unset for the delivered `dist/`. |

If neither is set, a production build refuses to guess and shows "not configured".

## Backend (`backend/.env`)
Required in production:

| Name | Notes |
|---|---|
| `APP_ENV=production`, `APP_DEBUG=false`, `APP_KEY` | `php artisan key:generate`; never commit |
| `APP_URL` | public API origin, https |
| `DB_CONNECTION=mysql`, `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD` | MySQL 8 |
| `FRONTEND_URL` | SPA origin, used in e-mail links |
| `CORS_ALLOWED_ORIGINS` | comma-separated SPA origins, exact, https |
| `SANCTUM_STATEFUL_DOMAINS` | SPA host(s) without scheme, e.g. `app.example.com` |
| `SESSION_DOMAIN` | parent domain with leading dot, e.g. `.example.com` (SPA and API must be same-site) |
| `SESSION_SAME_SITE=lax`, `SESSION_SECURE_COOKIE=true` | cookies over https only |
| `SESSION_DRIVER=database`, `QUEUE_CONNECTION=database`, `CACHE_STORE=database` | or Redis |
| `MAIL_*` | SMTP for verification, reset and opt-in notification e-mails |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `CLOUDINARY_FOLDER` | media uploads; the secret stays on the server |

Optional: `LOG_LEVEL`, `BCRYPT_ROUNDS`, `REDIS_*`.
