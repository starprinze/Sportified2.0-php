# Deployment guide

1. Provision MySQL 8 and a PHP 8.3 host (see `BACKEND_DEPLOYMENT.md`). Deploy `backend/`, set env (`ENVIRONMENT_VARIABLES.md`), migrate, start the queue worker.
2. Create the first platform administrator (see end of `BACKEND_DEPLOYMENT.md`).
3. Deploy the frontend to Netlify (`NETLIFY_DEPLOYMENT.md`), set `apiUrl` in `config.js`.
4. Walk through `docs/manual-verification-checklist.md` in a real browser. Do this before announcing.
5. Rollback: redeploy the previous Netlify deploy; for the API, redeploy the previous release. Migrations are additive; take a database backup before every `migrate`.

Order matters: API first, then frontend, so the SPA never points at a missing API.
