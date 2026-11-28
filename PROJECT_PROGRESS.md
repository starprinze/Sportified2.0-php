# SPORTIFIED 2.0 — PROJECT_PROGRESS

Last updated: 2026-11-25

## Current position
- **Phase 2, Stage 4 (sports, seasons, competitions, events, platform settings): implemented and verified** — `docs/phase2-stage4-status.md`. Backend 186 tests, frontend 422 tests. Tag `phase2-stage4`.
- **Phase 2, Stage 5 (teams, entries, players, rosters): implemented and verified** — `docs/phase2-stage5-status.md`. Backend 201 tests, frontend 426 tests. Tag `phase2-stage5`. Team logo upload (Stage 10) and match history (Stage 6) pending.
- **Phase 2, Stage 6 (fixtures, matches, results lifecycle): implemented and verified** — `docs/phase2-stage6-status.md`. Backend 220 tests, frontend 432 tests. Tag `phase2-stage6`. double_elim / group_knockout / swiss / walkovers NOT implemented on Laravel.
- **Phase 2, Stage 7 (standings, tie-breakers, history): implemented and verified** — `docs/phase2-stage7-status.md`. Backend 228 tests, frontend 435 tests. Tag `phase2-stage7`. Pages still compute tables in the browser; double-elim/group/swiss brackets NOT implemented.
- **Phase 2, Stage 8 (predictions, points ledger, per-event leaderboards): implemented and verified** — `docs/phase2-stage8-status.md`. Backend 245 tests, frontend 438 tests. Tag `phase2-stage8`. No all-events leaderboard by design; no true multi-process race test run.
- **Phase 2, Stage 9 (notifications, inbox, preferences, follows, queued mail): implemented and verified** — `docs/phase2-stage9-status.md`. Backend 259 tests, frontend 441 tests. Tag `phase2-stage9`. No preferences screen in UI; no platform-wide announcements, scheduled reminders or push.
- **Phase 2, Stage 3 (Organisations, memberships, permissions): implemented and verified** — `docs/phase2-stage3-status.md`. Backend 158 tests, frontend 415 tests, Pint/tsc/eslint/build passing. Spatie teams spike resolved. Suggested tag `phase2-stage3`.
- **Phase 2, Stage 2 (Authentication and Users): implemented and verified in this session** — see `docs/phase2-stage2-status.md`.
  Verified by running: backend 107 tests (Pint passing), frontend 407 tests, `tsc`, `eslint`, `vite build` passing.
  **Not yet committed or tagged** (suggested tag: `phase2-stage2`).
- Stage 1 (Foundation and Configuration): complete (tags `phase2-stage1`, `phase2-stage1-frontend`, HEAD `e75a294`); re-verified here (77 backend, 396 frontend).
- **Next stage: Stage 5 — teams/players** (then 6 fixtures/matches, 7 standings, 8 predictions, 9 notifications/streams/engagement, 10 media, 11 exports, 12 Supabase removal, Phase 3).
- Phase 1 (frontend): complete, tags `phase1-complete` (`8c51ab2`), `baseline-supabase-final` (`8e16337`).

## Carry-over
- Stages 4-12 and Phase 3 remain (see plan section 11); the final GitHub push, `sportified-v2.0.0` tag, Netlify dist and source ZIPs are NOT done. GitHub access is not authorised in this environment.
- Manual browser test of login against the running React app (`VITE_API_BACKEND_AUTH=laravel`); backend tests cannot exercise CSRF (skipped in testing).
- `access`, `organizations`, `adminUsers` have Laravel adapters (per-module selector); events/matches/etc. still Supabase.
- DemoSeeder not written (needs Stages 3-6). CI workflow never run. Larastan not installed.
- Lockfile resolved from GitHub sources (not Packagist); rebuild with `composer update` once Packagist is reachable.
- Audit-log triggers need `log_bin_trust_function_creators=1` (or SUPER) in production MySQL.
- Open product decisions: registration reveals taken emails; login does not require verified email; email change flow.

## Environment (2026-11-24)
npm and apt reachable; Packagist not. MySQL from apt (root = auth_socket; create the `sportified` user from the socket). Install recipe for
Composer from GitHub mirrors and the storage dirs: `docs/phase2-stage2-status.md`, "Environment notes".

## Exact next action
Commit Stage 2 (backend `app/Modules/Auth`, tests, config, frontend `src/api/auth*.ts`, `ResetPassword.tsx`, docs), tag, then start Stage 3 with the Spatie teams spike.
- Stage 10 (media, Cloudinary signed uploads, stream records): done; live Cloudinary not verified; YouTube status manual. See docs/phase2-stage10-status.md
- Stage 11 (CSV/PDF exports): done; Excel/DOCX and AI recap removed from the UI. See docs/phase2-stage11-status.md
- Stage 12 (Supabase removal, engagement, insights, polling realtime): done. See docs/phase2-stage12-status.md
- Phase 3 hardening, docs, packaging: done. See FINAL_QA_REPORT.md and FINAL_HANDOVER.md
