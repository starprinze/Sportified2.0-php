# Final handover

## What is delivered
- Laravel 13 API (`backend/`): modular monolith with Auth, Organisations, Permissions, Admin, Events, Teams, Matches, Standings, Predictions, Notifications, Media, Exports, Engagement, Insights, Settings. Multi-tenant by organisation, enforced in the database scope and tested.
- React frontend using only that API; Supabase is fully removed.
- Docs: `README.md`, `DEPLOYMENT_GUIDE.md`, `NETLIFY_DEPLOYMENT.md`, `BACKEND_DEPLOYMENT.md`, `ENVIRONMENT_VARIABLES.md`, `FINAL_QA_REPORT.md`, `PROJECT_PROGRESS.md`, `docs/manual-verification-checklist.md`, per-stage notes in `docs/`.

## Product rules, as implemented
Event-centric (no global leaderboard); score updates never finish a match (explicit Finish); finished results can be corrected with an append-only revision trail; standings are recalculated with history snapshots; predictions: sign-in, one per user per match, close at kick-off, +10 correct / 0 wrong, append-only ledger, reversal on correction, idempotent settlement; tournament history is never deleted (entries/matches with history are protected).

## Not implemented (honest list)
Double elimination, Swiss, group stage; walkovers, reopen, swap teams; Excel/Word export (CSV and a plain-text PDF only); AI recap; YouTube API automation (status is manual); push notifications, scheduled reminders, platform-wide announcements, a notification-preferences screen; team-logo upload; global top-predictors list; sub-8-second realtime (polling).

## Things to do before launch
1. Set Cloudinary variables and test one upload.
2. Configure SMTP and run the queue worker.
3. Create the first admin: `php artisan sportified:make-admin you@example.com`.
4. Run the manual checklist in a real browser on the deployed stack.
5. Tighten the Netlify `connect-src` once the API origin is fixed.
6. Old Supabase data was never recovered; the new database starts empty. UUID ids are accepted so a recovered export could be imported later (no importer was written).

## Repository state
Local git history with tags `phase2-stage1` ... `phase2-stage12`. No remote is configured in this environment, so nothing was pushed. See the final message for the exact push commands.
