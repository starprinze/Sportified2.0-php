# Phase 2, Stage 3 status: organisations, memberships, permissions

Verified by running the code (PHP 8.3.6, MySQL 8.0.46, Node 22), 2026-11-25.

| Check | Result |
|---|---|
| Backend `php artisan test` | 158 passed (107 before + 51 new), 591 assertions |
| Pint | passing |
| Frontend `vitest` | 415 passed (407 + 8), `tsc` clean, `eslint` 0 errors, `vite build` passing |

## Decisions taken (change by editing `RoleMatrix`, then `php artisan sportified:sync-roles`)

- **Role matrix**: the proposed matrix from plan section 4 was implemented as written (owner, organiser, staff, referee, media,
  volunteer, viewer). It lives in one place, `app/Modules/Permissions/RoleMatrix.php`; `tests/Feature/Permissions/RoleMatrixTest.php`
  restates the approved table independently and checks every role against every ability. The "legacy-equivalent" mode was not built.
- **Spatie spike (carried over from Stage 1): resolved.** `teams = true` with the team key `organisation_id`. Role *definitions* are global
  (`roles.organisation_id` NULL) and shared; *assignments* (`model_has_roles`) always name the organisation. The package's own migration
  uses bigint keys, so the module ships its own UUID version. `model_has_roles` has a composite foreign key to
  `organisation_memberships (organisation_id, user_id)`: the database refuses a role for a non-member, and the role disappears with the
  membership. Spiked in `SpatieTeamsSpikeTest`.
- One role per member per organisation.
- **Onboarding mode** is `config('sportified.onboarding_mode')` (`SPORTIFIED_ONBOARDING_MODE`: review default | auto | closed). It moves to
  `platform_settings` in Stage 4.

## Backend (`app/Modules/{Permissions,Organisations,Admin}`)

| Route | Who |
|---|---|
| `GET me/access` | any signed-in user: platform flag + memberships with role and permission list |
| `GET/PATCH organisations/{org}` | any member / `org.settings` |
| `GET/POST organisations/{org}/members`, `PATCH/DELETE .../members/{id}` | `members.manage`; only owners touch the owner role; an organisation always keeps one owner |
| `GET organisation-applications/mine`, `POST organisation-applications`, `PUT .../{id}` (answer a request for info), `POST .../{id}/withdraw` | the applicant (own applications only); needs a verified email; one open application per user; duplicate-name check |
| `admin/organisations` (list, create, delete, add member), `admin/applications` (list, approve, reject, request-info), `admin/users` (list, platform-role, disabled, password-reset, delete), `admin/audit-logs` | Super Admin only (401 anonymous, 403 others) |

- Approval is one transaction: organisation (unique, non-reserved slug) + owner membership + owner role + audit + notification email.
- Every tenant route is attacked by the existing cross-tenant route matrix (it now includes the new member and organisation routes, with
  forged ids for other organisations' memberships). A platform admin reaching a tenant route is still flagged and audited.
- Admin guard rails: you cannot disable, delete or demote yourself; the last active Super Admin cannot be removed; disabled users lose
  live sessions on their next request.
- A new `ApiProblem` exception renders deliberate failures (`owner_only`, `last_owner`, `application_open`, ...) in the standard error shape.
- **Deploy**: `php artisan migrate` seeds the roles; run `php artisan sportified:sync-roles` on every deploy so matrix changes apply.

## Frontend

`access`, `organizations` and `adminUsers` each became a dispatcher (`VITE_API_BACKEND_ACCESS|ORGANIZATIONS|ADMINUSERS=laravel`, default
Supabase) over `*.supabase.ts` / `*.laravel.ts`. The Laravel adapters translate to the shapes the pages already use (including
`organizer` <-> `organiser`), so those pages are unchanged. New: `api/applications.ts`, page `/start-an-organisation` (apply, follow, answer a
request for information, withdraw) and `/super-admin/applications` (review queue), linked from the Super Admin dashboard.

## Known limits

- Events (and therefore event counts, `canManageEvent`, per-event permissions) arrive in Stage 4: with the Laravel backend selected,
  organisation lists show 0 events and `canManageEvent` is false.
- Members are added by the email of an **existing** account (no invitation emails for new accounts yet).
- `impersonate` is not offered by the Laravel admin-users adapter (plan decision 6).
- `referee`, `media` and `volunteer` have permissions but no dedicated screens yet; `homeKind` treats only owner/organiser/staff as organisers.
- Not exercised in a real browser (no browser control available on this plan); the HTTP behaviour is covered by backend feature tests.
