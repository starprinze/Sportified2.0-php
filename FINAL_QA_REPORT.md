# Final QA report

Date: 2026-11-28. Every row below was run in this delivery, from a clean extraction of the source ZIP unless noted.

| Check | Command | Result |
|---|---|---|
| Backend tests | `php artisan test` (Pest, MySQL 8) | **Passed** 291/291, 1466 assertions |
| Backend style | `vendor/bin/pint --test` | **Passed** |
| Frontend types | `tsc --noEmit -p tsconfig.app.json` | **Passed** |
| Frontend lint | `eslint src` | **Passed** 0 errors, 16 warnings (react-refresh, pre-existing) |
| Frontend tests | `vitest run` | **Passed** 323/323 in 39 files |
| Production build | `npm run build` | **Passed** |
| Dist scan | grep `supabase`, `localhost`, `127.0.0.1` in `dist/` | **Passed** none found (built with no `VITE_API_URL`) |
| Source scan | grep `supabase`, `createClient`, `VITE_SUPABASE` | **Passed** none in code/config; only history docs and this migration note mention the old backend |
| Headless browser smoke | `scripts/smoke/browser-smoke.cjs` (Chromium + real Laravel API + MySQL) | **Passed** home, /events shows a seeded public event, cookie login, Super Admin dashboard; only console error was the expected 401 from `/me` while signed out |
| Full browser UAT | manual checklist | **Not run** - see `docs/manual-verification-checklist.md` |
| Live Cloudinary upload | - | **Not run** (no account); signing and registration tested with faked HTTP |
| YouTube | - | **Not run**; embeds only, status is manual |
| Multi-process race tests | - | **Not run**; double-award and duplicate-prediction protection rely on DB unique keys and row locks, tested sequentially |
| Load / performance test | - | **Not run** |
| Email delivery | - | **Not run** (log mailer); notifications are queued and tested with fakes |
| Pen-test | - | **Not run** |

## What the automated security tests cover
A route matrix attacks every tenant route for: anonymous access, wrong-organisation access, suspended member, missing permission, foreign ids in body (IDOR), and a positive control. Architecture tests forbid raw SQL, bypassing tenancy outside an allow-list, mass-assignment holes, and unauthenticated routes outside an allow-list. Auth: throttling, CSRF cookie flow, token and session handling.

## Test count note
The frontend count fell from 449 (before Stage 12) to 323 because about 125 tests exercised the deleted Supabase adapters, RLS mocks and client-side fixture generation. Server rules are covered by the backend suite.

## Known limitations
See `FINAL_HANDOVER.md`.
