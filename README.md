# SPORTIFIED 2.0

Multi-organisation, multi-sport tournament management. Organisations run their own events, teams, fixtures and results; the public follows live scores, brackets and standings, makes predictions (no betting) and climbs **per-event** leaderboards.

Design: **Midnight Precision** (Royal Violet, Titanium Silver; light, dark and system themes).

| Part | Stack |
|---|---|
| Frontend (`/`) | React 18, Vite, TypeScript, Tailwind, shadcn/ui, TanStack Query |
| Backend (`backend/`) | Laravel 13, PHP 8.3, MySQL 8, Sanctum (SPA cookies), Spatie Permission (teams = organisations), Pest |
| Media | Cloudinary (server-signed direct uploads) |
| Video | YouTube Live embeds; stream status is set manually by organisers |
| Hosting | Netlify (frontend), any PHP 8.3 host (API), Cloudflare in front |

## Run locally
```bash
# API
cd backend && cp .env.example .env && composer install && php artisan key:generate
php artisan migrate && php artisan serve          # http://localhost:8000
# Frontend
cd .. && cp .env.example .env && npm ci && npm run dev   # http://localhost:8080
```

## Tests
```bash
npm test && npx tsc --noEmit -p tsconfig.app.json && npm run lint && npm run build
cd backend && php artisan test && vendor/bin/pint --test     # needs MySQL, see backend/phpunit.xml
```

## Documents
`DEPLOYMENT_GUIDE.md` · `NETLIFY_DEPLOYMENT.md` · `BACKEND_DEPLOYMENT.md` · `ENVIRONMENT_VARIABLES.md` · `FINAL_QA_REPORT.md` · `FINAL_HANDOVER.md` · `docs/manual-verification-checklist.md` · `PROJECT_PROGRESS.md` · `docs/phase2-stage*-status.md` (per-stage notes) · `docs/history/` (earlier planning)

## Not implemented (do not rely on these)
Double elimination, Swiss and group-stage formats; walkovers, reopening a finished match, swapping teams; Excel/Word exports; AI match recap; YouTube API automation; push notifications and scheduled reminders; platform-wide announcements; global leaderboard (by design); team-logo upload.
