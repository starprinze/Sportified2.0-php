# Stage 12 — Supabase removal

## Replaced with Laravel
- Engagement: match commentary (organisers with `commentary.manage`) and anonymous emoji reactions (public, rate-limited, one per browser token per emoji).
- Insights: organisation overview, platform overview (platform admins only), the signed-in user's profile/prediction history.
- Realtime: polling (8 s visible, 60 s hidden, exponential back-off); same change-event contract as before.
- Exports (Stage 11), media/streams (Stage 10), home feed (composed from public endpoints).
- Runtime API address: `public/config.js` (no rebuild needed).

## Removed
- `@supabase/supabase-js`, `src/integrations/supabase`, `supabase/` (migrations, edge functions), every `*.supabase.ts` adapter, `VITE_SUPABASE_*`, `VITE_API_BACKEND*`, the QA mock harness (it faked the Supabase API), bun lockfiles.
- Group-stage UI (group manager and panel): the server has no group phase.
- AI match recap, Excel/Word exports, team-logo upload, walkovers/reopen/swap (not implemented server-side).
- ~125 tests that exercised the deleted Supabase adapters / RLS mocks. Server rules are covered by the backend suite.

## Known gaps
- Home "top players" is empty by design (leaderboards are per event). Home highlights come from the first three events' galleries. Prediction counts on analytics are public per-event aggregates, so draft events show none.
- Polling means updates arrive within ~8 s, not instantly.
