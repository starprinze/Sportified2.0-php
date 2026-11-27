# Stage 10 — Media (Cloudinary) and live streams

## Implemented
- `media_items` (per event, tenant-scoped) and `live_streams` (one per match, optimistic-concurrency token).
- Signed Cloudinary uploads: the server signs a ticket for the event folder, the browser uploads directly to Cloudinary, then registers the result. The API secret never reaches the browser.
- Registration verifies https, host `res.cloudinary.com`, configured cloud, event folder and duplicates.
- Public gallery and per-event counts; organiser list, caption edit and delete (best-effort Cloudinary delete).
- Stream records: YouTube URL allow-list, status (scheduled/live/ended) set manually by organisers, enable/disable, 409 on stale edits.
- Frontend adapters (`media.laravel.ts`, `streams.laravel.ts`) with tests.

## Not verified / not provided
- Cloudinary calls are faked in backend tests; no live Cloudinary account was exercised.
- YouTube status is manual. There is NO YouTube API automation (no broadcast creation, no status sync).
- Netlify headers/CSP, if added, must allow `api.cloudinary.com` (connect) and `res.cloudinary.com` (img/media).

## Tests
Backend 276 passed, Pint passed. Frontend 447 passed, tsc clean, eslint 0 errors (16 pre-existing warnings), vite build passed.
