# Sportified Phase 2: audit and architecture plan

Status: **PROPOSAL, awaiting approval. No backend code has been written.** The only change to the repository for this
deliverable is this file. Labels: **[V]** verified in the repository or environment, **[A]** assumption or design proposal,
**[?]** open decision.

---

## 0. Summary

Replace Supabase with a Laravel + MySQL modular monolith in `backend/`, keep the React app and its `src/api` boundary, and migrate
in the 12 stages you specified. Four findings shape the whole plan:

1. **Tenant isolation must be engineered, not inherited.** Supabase RLS currently enforces isolation in the database. MySQL has no
   row-level security, so the tenancy kernel and a cross-tenant test harness are built first (Stage 1, before any business module).
2. **The original Supabase backend is probably not available for comparison.** "Run both backends and compare" is therefore not a
   safe assumption. Parity is proven with contract tests, golden-master tests against the existing TypeScript engines, and by
   re-running the Phase 1 visual/a11y harness against Laravel seeded with the same data. [A, depends on decision 1 below]
3. **Business rules live in three places that must be reproduced server-side:** 16 SQL functions and 12 triggers (results, points,
   notifications, access checks), ~1,100 lines of browser-side fixture/bracket/group/standings engines, and 3 edge functions
   (admin users, exports, AI recap). None may be trusted to the client any more.
4. **This sandbox cannot yet install Laravel** (Packagist is blocked). See section 10; it decides *where* implementation happens.

Recommended ordering is exactly your 12 stages. Stage 1 additionally contains the tenancy kernel and security-test harness.

---

## 1. Phase 1 repository audit [V]

**Rollback points.** `phase1-complete` = HEAD = `8c51ab2`; `baseline-supabase-final` = `8e16337` (the original upload), 18 commits earlier;
working tree clean. A `phase2-start` tag should be created from HEAD on approval.

**Docs read.** `docs/data-access-layer.md` (boundary rules), `docs/phase1-qa-report.md` (what was and was not visually reviewed),
`qa/README.md` (harness usage). The QA harness is reusable as the end-to-end parity check (section 11).

**The `src/api` boundary.** 25 non-test files, 136 exported functions; the project has 36 test files. ESLint enforces
that nothing outside `src/api` (and tests) imports the backend client; the check reports 0 violations.

**Every remaining Supabase dependency.**

| Kind | Where | Count |
|---|---|---|
| Client + types | `src/integrations/supabase/{client,types}.ts` (types are imported by nothing) | 2 files |
| Auth | `api/auth.ts`: getUser, getSession, onAuthStateChange, signInWithPassword, signUp, signOut, resetPasswordForEmail, updateUser; consumed by `useAuth`, `Login`, `ForgotPassword`, `ResetPassword`, `Profile` | 8 calls |
| Tables / views queried | events, teams, matches, groups, players, predictions, points, notifications, event_photos, live_streams, match_events, match_reactions, organizations, organization_members, profiles, user_roles, app_config (`audit_log` only through the edge function) + views `leaderboard`, `event_leaderboard` | 17 + 2 |
| RPC | `can_manage_event`, `admin_exists`, `claim_first_admin` | 3 |
| Edge functions | `admin-users` (336 lines), `export-event` (486), `match-summary` (149) | 3 |
| Storage buckets | `event-photos`, `team-logos` | 2 |
| Realtime | `subscribeToChanges` used at 11 call sites (about 10 distinct channels) on: matches, notifications, event_photos, live_streams, match_events, match_reactions | 11 |
| Build/PWA | `vite.config.ts` (Supabase storage cache rule; `vendor-supabase` chunk), `package.json` (`@supabase/supabase-js`) | 3 |
| Tests | 12 test files mock the Supabase client (`src/test/supabaseMock.ts`) | 12 |
| Config/docs | `.env` (untracked, never committed), `.env.example`, `README.md`, `eslint.config.js`, 3 code comments | |
| Backend source | `supabase/migrations` (23 files), `supabase/functions` (3), `supabase/config.toml` | |

**Behaviour that must be preserved** (all exercised by the Phase 1 tests and QA harness): every existing route and the role-aware
redirects; light/dark/system themes; every list/filter/state on the screens restyled in Phase 1; prediction rules (below); fixture
formats (single/double elimination, round robin, league, group + knockout, Swiss, custom); the 10-sport profile registry; match
lifecycle (13 statuses); live commentary, reactions and YouTube Live embed configuration (frontend built, backend pending);
Cloudinary gallery; exports (PDF, Excel, CSV, DOCX); Super Admin user/role management with audit log.

**Server-side rules found in SQL that Laravel must reproduce [V]:**
- A match result (`team_a`/`team_b`/`draw`) is derived on update: winner id first, otherwise score comparison; cleared when a
  completed match is reopened.
- Correct predictions earn a flat **10 points**, idempotent via a unique key; no points are ever revoked.
- A match accepts predictions only while `status = pending`, no result, and the deadline (if any) has not passed. Other users'
  predictions become visible only after that window closes; managers always see them.
- A notification is created when a team registers and when a match completes with a winner.
- Live streams: 11-character YouTube id, canonical URL, status in {scheduled, live, offline, ended}, hidden unless enabled.

**Existing weaknesses the backend should fix rather than copy [V]** (each needs your approval as a behaviour change):
1. Changing a result after points were awarded leaves wrong points in place. Proposal: append-only ledger with reversals.
2. `notifications.read_at` is a single flag on the row, so one user marking "read" marks it for everyone. Proposal: per-user read state.
3. `match_reactions` accepts anonymous inserts keyed by a self-reported client id (spam-able); `match_events` has no foreign key to `matches`.
4. `events.organization_id` is nullable, so events can exist outside any tenant.
5. Teams and players are per-event rows; the UI already treats same-name teams as one identity across events.
6. `admin-users` can mint a login link for any user ("impersonate"), and a public "claim first admin" endpoint exists (race to become admin).
7. Cloudinary uploads use an unsigned preset configured in a publicly readable `app_config` table.
8. A migration hardcodes a personal email as admin. It is **not** carried over; first admin is created by CLI.

---

## 2. Principles and what we deliberately avoid

Modular monolith, one deployable. Thin controllers, one **Action class per business operation**, Eloquent models used directly,
Form Requests for validation, API Resources for output, Policies for authorisation. Laravel conventions over bespoke layers.

Not introduced: microservices, separate tenant databases, CQRS/event sourcing, GraphQL, repository-pattern abstraction over
Eloquent, Octane, Horizon, Redis (until justified: see section 10). Cache and queue use the `database` driver first.

---

## 3. Laravel backend structure (`backend/`)

```
backend/
  app/
    Core/                    # kernel shared by all modules (no business logic)
      Tenancy/               # TenantContext, BelongsToOrganisation trait + scope, ResolveOrganisation middleware, withoutTenancy()
      Http/                  # ApiController, error renderer, pagination, Resource base, rate-limiter definitions
      Audit/                 # AuditLogger, AuditPlatformAccess middleware, immutable AuditLog model
      Support/               # Uuid v7 helpers, Clock, domain exceptions
    Modules/
      Identity/              # users, auth, profile, platform admin user management
      Organisations/         # organisations, memberships, roles/permissions, applications (onboarding)
      Sports/                # sports catalogue + rule profiles
      Competitions/          # seasons, competitions, events, stages, groups
      Teams/                 # teams, event entries, players, rosters
      Matches/               # matches, lifecycle, brackets, engines, match events, standings
      Predictions/           # predictions, points ledger, leaderboards
      Engagement/            # reactions, commentary, notifications, live streams
      Media/                 # galleries, media items, Cloudinary service
      Exports/               # PDF/Excel/CSV/DOCX, match recap generator
      Platform/              # platform settings, dashboards, analytics, entitlements seam (no billing)
        (each module: Models/ Actions/ Http/{Controllers,Requests,Resources}/ Policies/ Events/ Listeners/ Database/{migrations,factories,seeders}/ routes.php)
  tests/
    Security/                # cross-tenant harness, architecture tests (written first)
    Contract/                # golden-master + API contract tests
  config/ database/ routes/ ...
```

Module rules (enforced by architecture tests): modules call each other only through Actions or events, never reach into another
module's models for writes; `DB::table`/raw SQL is allowed only in named query classes; every model with `organisation_id` uses
`BelongsToOrganisation`.

**Stack.** PHP 8.3+, current stable Laravel at scaffold time (12 or newer; verify at install), MySQL 8 (utf8mb4, InnoDB),
Sanctum, Spatie Laravel Permission v6 (teams on), Pest (+ arch plugin), Larastan, Pint, `dedoc/scramble` (OpenAPI), Cloudinary PHP SDK,
dompdf + PhpSpreadsheet + PhpWord for exports.

**Conventions.** `/api/v1`, JSON, API Resources emitting the **current frontend field names** (`team_a`, `score_a`, nested
relations) so pages do not change; one error shape `{message, code, errors?}` mapped to the existing `ApiError`; cursor pagination
for lists that can grow; per-route rate limits; UUID primary keys (v7 for new rows). UUIDs are chosen over ULIDs/auto-increment so
any recovered Supabase export imports with its original ids and existing deep links stay valid.

---

## 4. Multi-tenancy and permission architecture

**Model.** Shared database; the tenant is the **organisation**. Every tenant-owned table has `organisation_id NOT NULL`, indexed,
foreign-keyed. Child tables also carry a **composite foreign key** `(organisation_id, parent_id)` to the parent's
`(organisation_id, id)`, so the database itself rejects a row that points at another tenant's parent.

**Tenant context (fail closed).**
- `ResolveOrganisation` middleware takes `{organisation}` from the route, verifies the authenticated user is an **active member**
  (or an audited platform admin), and sets `TenantContext`.
- `BelongsToOrganisation` adds a global scope bound to `TenantContext`. If a tenant model is queried with **no context set**, it
  throws. The only bypass is `withoutTenancy($reason)`, allowed only in allow-listed classes (public read queries, queue
  bootstrap), enforced by an architecture test.
- **Frontend-supplied ids are selectors, never authority.** A route organisation id is validated against memberships; request-body
  `organisation_id`, `owner_id`, `winner_id`, `result`, `points` are rejected or ignored; `organisation_id` on new rows is copied
  from the already-authorised parent. Queue jobs carry the organisation id explicitly and re-establish context.
- Public endpoints use dedicated query classes and explicit Resources, so only published fields are exposed.

**Roles and permissions.** Spatie with `teams = true`, `team_foreign_key = organisation_id`: one user can hold different roles in
different organisations. Platform admin is **not** a tenant role: `users.platform_role` (null | `super_admin` | later `support`).
Membership rows (status active/invited/suspended) are the source of truth for belonging; role assignment requires an active
membership (tested). [A, spike in Stage 1: confirm Spatie's handling of role definitions shared across teams]

Proposed role matrix (**[?] needs your approval**; "legacy-equivalent" mode, where organiser and staff both manage everything as
today, is available if you prefer parity first):

| Permission | owner | organiser | staff | referee | media | volunteer | viewer |
|---|---|---|---|---|---|---|---|
| organisation settings, delete, ownership transfer | all | settings only | no | no | no | no | no |
| manage members and roles | yes | yes (not owners) | no | no | no | no | no |
| create/edit/archive events, stages, groups | yes | yes | yes | no | no | no | no |
| manage teams, entries, rosters | yes | yes | yes | no | no | no | no |
| generate/edit fixtures, lock | yes | yes | yes | no | no | no | no |
| score, start, finish matches | yes | yes | yes | yes | no | no | no |
| commentary, live control | yes | yes | yes | yes | no | yes | no |
| gallery and live-stream configuration | yes | yes | yes | no | yes | no | no |
| publish notifications | yes | yes | yes | no | no | no | no |
| view all predictions, analytics, exports | yes | yes | yes | no | no | no | view |

**Audited Super Admin access.** Policies grant platform admins access through `before()`, which flags the request; a terminable
`AuditPlatformAccess` middleware writes an immutable `audit_logs` row for every mutating request and every read of non-public
organisation data made under that flag (actor, organisation, route, subject, IP, request id). No silent bypass exists: a super
admin without the flag path cannot read tenant data.

**Cross-tenant test strategy (built in Stage 1, before business modules).**
1. **Route matrix**: auto-discovers every route tagged tenant-scoped; for each, a user in Org B calls it with Org A's ids
   (path, query and body) and must receive 403/404 with no leaked data; anonymous gets 401.
2. **Schema/model lint**: every tenant table has `organisation_id` + FK + composite parent FK; every such model uses the trait.
3. **Fail-closed tests** and allow-list architecture test for `withoutTenancy`.
4. **IDOR/mass-assignment**: payloads carrying foreign or forged ids are rejected (also at DB level via composite FKs).
5. Queue job and export tenancy; public-resource **field allow-list snapshots** (no private field can appear).
6. **Role matrix** tests (role × permission, table-driven, mirroring the table above).
7. Super Admin audit tests (access works, produces a log row; non-admins cannot).
8. Idempotency/concurrency tests for point awards and result finalisation.

---

## 5. Authentication strategy

- **Laravel Sanctum SPA (cookie) authentication** as primary: HttpOnly session cookie + CSRF, no tokens in `localStorage`.
  Works in local development across `localhost` ports and in production if the SPA and API share a registrable domain
  (for example `app.` and `api.` subdomains). Bearer personal access tokens are kept only for future non-browser clients.
  If hosting later forces different sites, token mode is the fallback; `src/api/auth.ts` hides the difference. [?] decision 2.
- Endpoints: `GET /sanctum/csrf-cookie`, `POST /auth/register`, `/auth/login`, `/auth/logout`, `/auth/forgot-password`,
  `/auth/reset-password`, `GET /me`, `PATCH /me/profile`, `PUT /me/password`, email verification routes.
- Throttling (login per IP and per account), password hashing via Laravel defaults, optional email verification required before
  creating an organisation application, session regeneration on login, generic error messages, disabled accounts blocked.
- `onAuthChange` is re-implemented in the frontend as an in-memory emitter + `BroadcastChannel` (cross-tab) + revalidation of
  `/me` on focus and on any 401. `Login`, `ForgotPassword`, `Profile` need no UI change. `ResetPassword` changes how it reads the
  token (query parameter instead of Supabase's hash event); visual design unchanged.
- First Super Admin: `php artisan sportified:create-super-admin {email}` (interactive password). The public "claim first admin"
  endpoint is **not** ported; `adminExists` always reports true, so that UI branch becomes dormant with no frontend edit.
- Planned hardening (Phase 3): TOTP 2FA for platform admins, session management page, security headers at the edge.

---

## 6. Organisation onboarding design

Separate from the public sports experience: its own routes and shell, not linked from public navigation beyond the existing
"Organizer login" footer link. This also resolves the Phase 1 finding that `CreateOrganization` was unreachable.

Flow: sign up or sign in, then `/start-an-organisation` application form (organisation name, type, country, contact, what they
will run, sports), then an application status page (`draft`, `submitted`, `under_review`, `needs_info`, `approved`, `rejected`,
`withdrawn`). The status page lives **outside** the organiser area, so `AdminGuard` semantics stay unchanged. Super Admins get a review queue under `/super-admin/applications` with approve, reject, request-info and a decision
note. Approval runs in one transaction: create organisation (server-generated unique slug, reserved slugs blocked), create the
owner membership and role, write audit entries, queue the notification email.

`platform_settings.onboarding_mode` = `review` (default) | `auto` | `closed`, so the still-undecided approval workflow is a
configuration switch, not a rebuild. Abuse controls: one open application per user, verified email, rate limits, duplicate-name
check. **Not implemented:** payments, checkout, subscriptions, plan enforcement. Extensibility seams only: `organisations.plan_key`
(default `free`), an `Entitlements` interface with an allow-everything implementation, and room for usage counters.

---

## 7. MySQL schema proposal

### 7.1 Domain hierarchy (answers "do not simply rename events to competitions")

```
Organisation (tenant)
 ├─ Season (optional calendar container, e.g. "2026/27")
 ├─ Competition (a named, repeatable competition: sport, default rules, branding; e.g. "Inter-Faculty Cup")
 │    └─ Event  = one played edition/tournament (dates, status, stages, entries, fixtures)  <- today's `events` row
 │         ├─ Stage(s)  knockout | double elimination | round robin | league | group | Swiss
 │         │    └─ Group(s) (for group stages)
 │         ├─ Entries   (a Team enrolled in this Event)
 │         └─ Matches   (belong to a stage; linked to next matches for bracket advancement)
 └─ Team (organisation-level identity, reused across events)
```

`events.competition_id` and `season_id` are **nullable**, so every current event still works unchanged and the UI keeps saying
"events". Competitions and seasons appear in the UI later, additively. "Competition-team relationships" are modelled as **event
entries** (a team's participation, seed, group and status are properties of one edition, not of the long-lived competition). If a
competition ever needs a standing membership list (for example a permanent league roster), a `competition_teams` table can be
added without disturbing entries. [?] decision 12.

### 7.2 Tables

Tenant-owned tables are marked **T** (carry `organisation_id`).

| Table | Purpose | Key columns and relationships |
|---|---|---|
| `users` | Accounts (replaces `auth.users` + `profiles`) | email unique, password, username, email_verified_at, `platform_role`, disabled_at, last_login_at, soft deletes |
| `sessions`, `password_reset_tokens`, `personal_access_tokens` | Laravel/Sanctum infrastructure | standard |
| `roles`, `permissions`, `model_has_roles` (+ organisation team key), `role_has_permissions` | Spatie, organisation-level teams | roles: owner, organiser, staff, referee, media, volunteer, viewer |
| `organisations` | The tenant | name, slug unique, type, country, logo, description, status, `plan_key`, owner_id, approved_at, soft deletes |
| `organisation_applications` | Onboarding requests (pre-tenant) | applicant user, proposed name/type/country/contact/description, status, reviewer, decision_note, organisation_id on approval |
| `organisation_memberships` | Who belongs to which organisation | organisation, user, status, invited_by, unique(organisation,user); roles via Spatie per organisation |
| `sports` | Platform catalogue, seeded from the 10-sport registry | key, name, icon, category, `rules` JSON (score direction, draws, periods, standings points, tie-breakers, event types) |
| `seasons` **T** | Optional calendar grouping | organisation, name, starts_on, ends_on |
| `competitions` **T** | Repeatable competition identity | organisation, sport, name, slug, default format and rules overrides, visibility |
| `events` **T** | One edition/tournament (today's events) | organisation, competition?, season?, sport, name, dates, status, visibility, format, soft deletes |
| `event_stages` **T** | Format building blocks; lets any format compose (group then knockout) | event, position, type, name, config JSON (legs, qualify counts, seeding) |
| `stage_groups` **T** | Groups inside a group stage (today's `groups`) | stage, name, sort_order, qualify_count |
| `teams` **T** | Organisation-level team identity | organisation, name, short name, logo, affiliation (today's "department") |
| `event_teams` **T** | Entry of a team into an event | event, team, display name snapshot, seed, group, status, captain, roster notes (today's roster text) |
| `players` **T** | Person identity within an organisation (optional link) | organisation, name, photo |
| `roster_entries` **T** | A player on an entry's roster (today's `players` rows) | event_team, player?, name, jersey, position, photo, is_captain |
| `matches` **T** | A fixture and its result | event, stage, group?, bracket, round, number, leg, label, entry_a/entry_b, schedule, venue, `status` (13 values), score_a/score_b, winner_entry, `result`, `result_version`, locked, prediction_deadline, summary, **next_match / loser_next_match links** |
| `match_periods` **T** | Per-period scores for sets/quarters/halves (extension) | match, period, score_a, score_b |
| `match_events` **T** | Commentary/timeline | match (real FK), type, minute, body, created_by |
| `match_reactions` **T** | Anonymous reactions | match, emoji, visitor_key; rate limited |
| `standings` **T** | Cached table, recomputed on every result change; matches remain the source of truth | event, stage, group?, entry, played/won/drawn/lost, for/against, points, rank |
| `predictions` **T** | A user's pick | user, match, pick, unique(user,match); organisation denormalised from the match |
| `points_ledger` **T** | Append-only points, idempotent | user, match, event, reason, signed points, result_version, reverses_id?, unique(user,match,reason,result_version) |
| `galleries` **T** | Event media collections | event?, title, visibility |
| `media_items` **T** | Cloudinary-backed images/videos | gallery, type, public_id, urls, size, caption, uploaded_by, status |
| `live_streams` **T** | YouTube embed config per match | match unique, provider, external_id (11 chars), url, status, is_enabled |
| `notifications` **T** (nullable org for platform-wide) | Public/org feed items | org?, event?, match?, team?, type, title, body, audience |
| `notification_reads` | Per-user read state (fixes shared flag) | notification, user, read_at |
| `audit_logs` | Immutable audit trail | actor, platform_access flag, organisation?, action, subject, request id, ip, properties JSON |
| `platform_settings` | Replaces `app_config` | key, value JSON, is_public |
| `export_jobs` **T** (only if exports become queued) | Async export tracking | event, requester, format, status, file expiry |
| `jobs`, `failed_jobs`, `cache` | Laravel infrastructure | standard |

**Key constraints:** unique `(organisation_id, id)` on parents for composite FKs; unique slug per organisation for events and
competitions; `matches` indexes on `(event_id, round, match_number)`, `(organisation_id, status)`, `(event_id, scheduled_at)`;
`points_ledger` unique key above; `live_streams.match_id` unique; check/validation of YouTube id format in the Form Request and a
DB check.

**Server-owned engines** (ported from `fixtures.ts`, `groups.ts`, `standings.ts`, `lib/sports`): `FixtureGenerator` strategies
(single/double elimination, round robin, league, Swiss, group stage, custom), `ResultResolver` (reads the sport's rules, so
athletics' lower-wins and draw-less sports work), `BracketAdvancer` (follows explicit `next_match` links instead of the browser's
round/number arithmetic), `StandingsCalculator` (tie-breakers from sport rules, head-to-head), `PredictionSettler`. All finalise a
match inside one transaction with a row lock, bump `result_version`, recompute standings, settle predictions (idempotent, with
reversals when a result is corrected), and emit notifications. Sports are **data** (`sports.rules`), so new sports need no code.

**Legacy to new mapping.** `auth.users` + `profiles` to `users`; `user_roles(admin)` to `users.platform_role=super_admin`;
`organizations` to `organisations`; `organization_members` to `organisation_memberships` + Spatie roles (the `org_role` enum values
map one-to-one, owner derived from `owner_id`); `events` to `events`; `teams` to `teams` + `event_teams` (de-duplicated per
organisation by name); `players` to `roster_entries`; `groups` to `event_stages` + `stage_groups`; `matches` to `matches`;
`points` to `points_ledger`; `event_photos` to `media_items`; `app_config` to `platform_settings`; `audit_log` to `audit_logs`.
No production data is currently recoverable, so migration is schema and seed only. An `import-supabase-export` command is written
only if a real export surfaces (Supabase password hashes are bcrypt, which Laravel accepts).

---

## 8. Frontend-to-backend API migration map

**Mechanism.** Move today's Supabase implementations to `src/api/backends/supabase/` unchanged; add `src/api/backends/http/` per
module; each `src/api/<module>.ts` re-exports one of them chosen by `VITE_API_BACKEND` (`supabase` | `laravel`), with optional
per-module override for local development. Function signatures and return shapes do not change, so pages and tests above the
boundary stay as they are. Nothing under `backends/supabase/` is deleted until Stage 12. A thin `http/client.ts` handles
credentials, CSRF, error mapping to `ApiError`, and 401 handling. `realtime.ts` is first refactored (while still on Supabase)
from table/filter subscriptions to **topic** subscriptions, a one-line change at 11 call sites, so polling now and Reverb in Phase 3
are drop-in. Until Reverb, topics poll their resource endpoint (visibility-aware, ETag/If-None-Match).

| Stage | Module (functions) | Laravel endpoint(s) | Notes |
|---|---|---|---|
| 2 | `auth` (getCurrentUser, getSession, onAuthChange, signIn, signUp, signOut, requestPasswordReset, updatePassword) | `/sanctum/csrf-cookie`, `POST /auth/login`, `/auth/register`, `/auth/logout`, `/auth/forgot-password`, `/auth/reset-password`, `GET /me`, `PUT /me/password` | emitter + BroadcastChannel for onAuthChange |
| 2 | `auth` (adminExists, claimFirstAdmin) | retired; CLI bootstrap | UI branch dormant |
| 2 | `profile` (fetchProfileOverview, saveUsername) | `GET /me/profile`, `PATCH /me/profile` | includes points and history |
| 3 | `access` (fetchAccess, hasSuperAdminRole, fetchHomeKind, canManageEvent) | `GET /me/access` (platform flag + memberships); event abilities embedded in the event resource | replaces 3-4 queries; returns a membership **list** (multi-org ready) |
| 3 | `organizations` (list+counts, getProfile, update, delete) | `GET /admin/organisations`, `GET/PATCH /organisations/{org}`, `DELETE /admin/organisations/{org}` | delete = soft delete |
| 3 | `organizations.createOrganization` | `POST /organisation-applications` (+ admin `POST /admin/organisations`) | onboarding, section 6 |
| 3 | `organizations` (members list, changeMemberRole, removeMember) | `GET/PATCH/DELETE /organisations/{org}/members` | role matrix enforced |
| 3 | `adminUsers.callAdminUsers` actions: list, audit, setRole, assignOrg, setDisabled, deleteUser, resetPassword, grant/revoke | `GET /admin/users`, `GET /admin/audit-logs`, `PUT /admin/users/{u}/platform-role`, `POST /admin/users/{u}/memberships`, `PUT /admin/users/{u}/disabled`, `DELETE /admin/users/{u}`, `POST /admin/users/{u}/password-reset` | `impersonate`: see decision 6 |
| 4 | `events` (listActiveEvents, getEvent, countEventTeams) | public `GET /events`, `GET /events/{id}` (includes `teams_count`) | public Resource allow-list |
| 4 | `events` (listEventOptions, listScopedEvents, listManagedEvents, listFixtureEvents, listEventsForReports, create, update, delete, setEventStatus) | `GET/POST /organisations/{org}/events`, `PATCH/DELETE /organisations/{org}/events/{id}`, `PUT .../status`, `GET /admin/events` | `?fields=` for option lists; org id stamped server-side |
| 4 | `home.fetchHomeData` | `GET /public/home` (one composed response, with per-section failure flags) | |
| 4 | `dashboards`, `analytics.fetchPlatformAnalytics` | `GET /organisations/{org}/dashboard`, `GET /admin/dashboard`, `GET /admin/analytics` | counts in SQL |
| 4 | `settings` | `GET /public/settings`, `PUT /admin/settings` | Cloudinary secret never here |
| 4 | new | `GET /sports`, seasons and competitions CRUD (additive) | no UI required yet |
| 5 | `teams` (listEventTeams, listEventTeamNames/Ids, addTeam, updateTeam, removeTeam, fetchTeamProfile) | `GET/POST /events/{e}/entries`, `PATCH/DELETE /entries/{id}`, `GET /teams/{id}/profile` | entry + org team created together; profile aggregates same-name history |
| 5 | `players` | `GET/POST/PATCH/DELETE /entries/{id}/roster` | |
| 6 | `matches` (listFixtures, listPublicMatches, fetchEventMatches, listLiveMatchIds, fetchLiveControlMatches) | `GET /matches` (filters), `GET /events/{e}/matches`, `GET /matches/live` | nested team objects as today |
| 6 | `fixtures` (generateFixtures, resetFixtures, createManualMatch, updateFixture, swapHomeAway, deleteFixture, setFixtureLock, generateNextSwissRound) | `POST /events/{e}/fixtures/generate`, `DELETE /events/{e}/fixtures`, `POST/PATCH/DELETE /matches/{id}`, `PUT /matches/{id}/lock`, `POST /events/{e}/stages/{s}/swiss-rounds` | engines server-side |
| 6 | `fixtures` (submitScore, startMatch, reopenMatch, finishMatch, cancelMatch) + `matchActions` + `matches` (updateMatchScore, completeMatch, setMatchSummary, setPredictionDeadline) | `POST /matches/{id}/score`, `/start`, `/finish`, `/reopen`, `/cancel`, `/outcome` (walkover, postponed, abandoned), `PATCH /matches/{id}` | winner and result computed by the server only |
| 6 | `fixtures` (advanceWinner, dropLoser, resolveOutcome, swissPairings, isKnockoutBracket) | none (internal) | pure helpers become golden-master tests |
| 7 | `groups` (list, create, update, delete, assign, generateGroupStage, generateGroupPhase) | `GET/POST/PATCH/DELETE /events/{e}/stages/{s}/groups`, `POST /events/{e}/stages/{s}/generate` | |
| 7 | `groups.groupStandings`, `qualifiedTeams` | `GET /events/{e}/standings`, `GET /events/{e}/qualifiers` | client functions retained until parity verified |
| 8 | `predictions` (getMine, save, clear, countForMatches) | `GET/PUT/DELETE /matches/{id}/prediction`, counts in match resource | deadline enforced server-side |
| 8 | `predictions` (fetchEventLeaderboard, fetchTopPredictors), `analytics.fetchPredictionActivity` | `GET /events/{e}/leaderboard`, `GET /leaderboard`, `GET /organisations/{org}/predictions/activity` | from the ledger |
| 9 | `notifications` | `GET /notifications`, `POST /notifications/{id}/read`, `POST /notifications/read`, `POST/DELETE /organisations/{org}/notifications` | per-user read state |
| 9 | `engagement` (reactions, commentary) | `GET/POST /matches/{id}/reactions`, `GET/POST/DELETE /matches/{id}/events` | throttled |
| 9 | `streams` | `GET /events/{e}/streams`, `GET /matches/{id}/stream`, `PUT/DELETE /matches/{id}/stream` | visibility rule ported with tests |
| 9 | `realtime` | polling endpoints per topic (interim), Reverb in Phase 3 | |
| 10 | `media` (list, count, upload, remove, thumbnail), `teams.uploadTeamLogo`, `analytics.countMediaByEvent` | `GET /events/{e}/gallery`, `POST /uploads/sign`, `POST /events/{e}/gallery`, `DELETE /media/{id}` | signed Cloudinary uploads; secret stays on the server |
| 11 | `exports` (exportEventFile, generateMatchSummary) | `POST /events/{e}/exports`, `POST /matches/{id}/summary` | sync first; queue if slow |
| 12 | cleanup | none | section 9 |

---

## 9. Supabase replacement checklist

| Supabase capability | Laravel replacement | Stage | Verified by |
|---|---|---|---|
| Auth, sessions, password reset | Sanctum SPA auth, Laravel password broker | 2 | feature tests; login/reset flows in harness |
| `user_roles`, `has_role`, `is_super_admin` | `users.platform_role` + policies | 3 | role matrix tests |
| `organization_members`, `can_manage_org/event`, `owns_organization` | memberships + Spatie teams + policies | 3 | route-matrix + role tests |
| RLS (68 policies on 18 tables plus storage) | policies + tenant scope + composite FKs | 1-10 | cross-tenant suite grows each stage |
| `audit_log` + admin-users function | audit module + admin endpoints | 3 | audit tests |
| `result` trigger, points triggers | `ResultResolver`, `PredictionSettler` actions | 6, 8 | golden-master + idempotency tests |
| notification triggers | domain events + listeners | 9 | feature tests |
| `can_predict`, `predictions_revealed` | PredictionPolicy + service | 8 | rule-table tests |
| `live_streams_before_write` trigger | Form Request + model rules + DB checks | 9 | ported unit tests |
| Views `leaderboard`, `event_leaderboard` | ledger queries | 8 | query tests |
| Storage buckets | Cloudinary signed uploads | 10 | upload feature tests (SDK faked) |
| Realtime (11 subscriptions) | polling topics, then Reverb | 9 / Phase 3 | topic contract tests |
| Edge `export-event` | `Exports` module (queued if needed) | 11 | file-content tests |
| Edge `match-summary` (Lovable AI Gateway) | `MatchRecapGenerator` interface; template implementation first, provider by your choice | 11 | unit tests |
| `app_config` (public table) | `platform_settings` | 4 | tests |
| Client, types, mock, PWA cache rule, `vendor-supabase` chunk, dependency, ESLint rule, `supabase/` folder | delete (archived at tag) | 12 | grep shows no references; full gate |

---

## 10. Development environment requirements

**Needed on the machine that runs the backend:** PHP 8.3+ (bcmath, ctype, curl, dom, fileinfo, gd, intl, json, mbstring,
openssl, pdo_mysql, tokenizer, xml, zip), Composer 2, MySQL 8.0+, Node 20+ (existing frontend), Mailpit or similar for local email.
Docker is optional (Laravel Sail); alternatives are Laravel Herd, Laragon or XAMPP. Redis is **not** required until needed
(Reverb scaling, rate limiting at scale, queue throughput); early stages use `database` cache/queue. CI: GitHub Actions with a
MySQL service running Pest, Pint, Larastan, `composer audit`, `npm audit`, typecheck, vitest, lint, build.

**Verified in this sandbox [V]:** PHP, Composer and MySQL are not installed, but Ubuntu's package archive (reachable) offers
`php8.3-cli` 8.3.6, `mysql-server` 8.0.45 and `composer` 2.7.1. **`repo.packagist.org` and `packagist.org` are blocked**, while
GitHub is reachable. Composer needs Packagist's metadata host to resolve Laravel, Sanctum and Spatie; the package downloads
themselves come from GitHub, which is allowed. So Laravel cannot be installed here unless those two hosts are added to the
environment's allowed domains. Without that, I could write backend code but could not run its tests, and I will not claim
completion on untested code. This is the one question I need answered (end of this document).

**Secrets.** Names only in `.env.example`; real values never committed; `APP_DEBUG=false` outside local; Cloudinary API secret,
mail credentials, any AI key stay server-side.

---

## 11. Milestone plan (your 12 stages)

Sizes are relative effort: S small, M medium, L large, XL very large. **Definition of done for every stage:** (1) Pest tests incl.
the cross-tenant suite for the new endpoints; (2) OpenAPI generated and contract fixtures shared with the frontend tests;
(3) frontend HTTP implementation behind the flag, with vitest HTTP tests; (4) golden-master tests where an engine is ported;
(5) the Phase 1 QA harness suites for the affected pages re-run **against Laravel seeded with the same demo data** (the harness
mock data becomes a `DemoSeeder`); (6) typecheck, full tests, lint, production build; (7) a human visual pass on changed screens,
reported precisely; (8) security checklist review. Each stage ends with a tag and your approval before the next starts.

| # | Stage | Contents | Size |
|---|---|---|---|
| 1 | Foundation and configuration | `backend/` scaffold, CI, config, error shape, UUID v7, tenancy kernel, audit core, **cross-tenant harness + architecture tests with canary models**, OpenAPI, `DemoSeeder` skeleton, frontend `http/client.ts` + backend selector + `realtime` topic refactor | L |
| 2 | Authentication and users | Sanctum SPA auth, profile, reset/verification, throttling, CLI bootstrap | M |
| 3 | Organisations, memberships, permissions | tenancy in earnest, Spatie teams, role matrix, applications and review queue, platform admin user management, audit | L |
| 4 | Sports, seasons, competitions, events | schema, public listing, dashboards, settings, home feed | M |
| 5 | Teams and players | org teams, entries, rosters | M |
| 6 | Fixtures, matches, results | stages, generators, lifecycle, server-owned results, brackets with explicit links, locks | XL |
| 7 | Standings and brackets | group stage, qualification, standings table and recompute, bracket views | M |
| 8 | Predictions and points | rules, ledger, reversals, leaderboards, reveal policy | L |
| 9 | Notifications and match-day engagement | notifications, commentary, reactions, live streams, polling topics | M |
| 10 | Media and galleries | Cloudinary signed uploads, galleries, logos | M |
| 11 | Exports | PDF, Excel, CSV, DOCX, recap generator | M |
| 12 | Supabase removal | only after verified parity for every module | S |

Production cutover is a single event after Stage 11 (there is no live data to migrate); the deployment decision stays deferred and
needs your approval.

---

## 12. Risks, dependencies, unresolved decisions

**Technical risks.** (1) A missed tenant scope is a data leak: mitigated by fail-closed scope, composite FKs, architecture tests
and the route matrix, but it needs permanent discipline. (2) Porting the fixture/standings engines changes behaviour subtly:
mitigated by golden-master tests generated from the current TypeScript functions. (3) Response-shape drift breaks pages: mitigated
by compatibility Resources and shared contract fixtures. (4) Cookie auth depends on same-site hosting. (5) 12 test files depend on
Supabase mocks and are rewritten at their stage. (6) Polling is a stopgap until Reverb. (7) The Super Admin impersonation feature
is an account-takeover primitive. (8) Environment: Packagist access (section 10).

**Dependencies.** Cloudinary account (cloud name, API key, secret) for Stage 10; an email provider for production; a decision on AI
summaries; domain topology before production.

**Unresolved decisions** (defaults apply unless you say otherwise at approval):

| # | Decision | My default |
|---|---|---|
| 1 | Is any Supabase backend reachable (project alive, or a real data export)? | assume not; no live comparison |
| 2 | Cookie vs token auth | cookie, same-site hosting |
| 3 | Where is backend code built and tested? | **asked below** |
| 4 | Role permission matrix | the table in section 4 (or legacy-equivalent mode) |
| 5 | Points when a result is corrected | reverse and re-award via the ledger |
| 6 | Impersonation | not ported in first pass; later as audited, time-boxed support access with banner |
| 7 | Notification read state | per user |
| 8 | AI recap | interface plus deterministic template first; provider chosen later |
| 9 | Onboarding approval workflow | review by default, `auto`/`closed` available by setting |
| 10 | Event visibility | public by default for parity; `unlisted`/`private` available |
| 11 | Team identity | organisation-level teams with per-event entries |
| 12 | `competition_teams` vs event entries | entries only; competition membership later if needed |
| 13 | Organisation deletion | soft delete with retention |
| 14 | Organisers and media role manage their galleries | yes (today only Super Admin can) |
| 15 | Platform-admin 2FA timing | Phase 3 |
| 16 | Local Supabase reference stack for differential testing | only if you have Docker and want it |
