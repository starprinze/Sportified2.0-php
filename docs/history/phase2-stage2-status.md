# Phase 2, Stage 2 status: authentication and users

Verified by running the code in this environment (PHP 8.3.6, MySQL 8.0.46, Laravel 13, Node 22), 2026-11-24.

| Check | Result |
|---|---|
| Backend `php artisan test` | 107 passed (77 from Stage 1 + 30 new), 283 assertions |
| Pint | passing |
| Frontend `vitest` | 407 passed (396 + 11 new), needs a `.env` with the `VITE_SUPABASE_*` values (dummy values are fine) |
| `tsc`, `eslint`, `vite build` | passing |
| Larastan, CI workflow | still not installed / not run (unchanged from Stage 1) |

Mutation checks (a change that should break a test did): logout not invalidating the session, disabled accounts allowed to log
in, Sanctum's stale-session check switched off.

## What exists

Module `backend/app/Modules/Auth` (`AuthServiceProvider`, `routes.php`, Http/{Controllers,Requests,Resources,Middleware}, Console).
Routes under `/api/v1` (Sanctum's `GET /sanctum/csrf-cookie` is outside it):

| Route | Notes |
|---|---|
| `POST auth/register` | lower-cases email, name defaults to the email's local part, signs the user in, sends the verification email. `platform_role`, `disabled_at`, `email_verified_at` can never be set by a client. |
| `POST auth/login` | wrong password, unknown email and disabled account give the identical 422. New session id on login. Records `last_login_at`. |
| `POST auth/logout` | invalidates the session. |
| `POST auth/forgot-password` | always 202 with the same body (no account enumeration). Reset link points at `FRONTEND_URL/reset-password?token=&email=`. |
| `POST auth/reset-password` | token + email + new password; single use. |
| `GET auth/email/verify/{id}/{hash}` | signed URL, redirects to `FRONTEND_URL/login?verified=1`. `POST auth/email/resend` for signed-in users. |
| `GET me`, `PATCH me/profile`, `PUT me/password` | profile edits name and username only. Password change needs the current password and ends other sessions. |

- **Throttling**: login is limited per IP (30/min), per account (10/min) and per account+IP (5/min); register 5/min/IP;
  anything that sends email 10/min/IP and 6/hour/account. 429 uses the standard error shape.
- **Disabled accounts** are locked out of a live session on the next request (`EnsureAccountActive`).
- **Password change elsewhere ends live sessions**: provided by Sanctum's own `authenticate_session` middleware (covered by a test).
- **First Super Admin**: `php artisan sportified:make-super-admin {email} [--name=]`, password asked with hidden input (or promotes an
  existing account). Audited as `platform.super_admin_granted`. There is no public claim-first-admin route and no hardcoded email;
  a test asserts that no route containing `admin` or `claim` exists.
- **Password policy**: min 10, letters and numbers (`Password::defaults()`); breached-password check only in production.
- **Tests**: `tests/Feature/Auth/*`, plus `tests/Security/AuthRoutesTest.php` (every API route is authenticated unless on an explicit
  public allow-list; every public write route is throttled). `tests/TestCase.php::spa()` makes requests behave like the React app:
  right Origin, real session cookie round trip, guards and session store dropped between requests.

## Frontend

`src/api/auth.ts` is now a dispatcher: `VITE_API_BACKEND_AUTH=laravel` selects `auth.laravel.ts` (Sanctum cookie auth through
`api/http/client.ts`); default stays Supabase (`auth.supabase.ts`, the old code, unchanged). Shared types in `auth.types.ts`.
`ResetPassword.tsx` handles both flows (token + email in the URL for Laravel, recovery session for Supabase).
Laravel's `adminExists()` returns true and `claimFirstAdmin()` returns false, so the "claim first admin" card never shows.

## Known limits / decisions

- **Not run end to end against a real browser.** CSRF enforcement is skipped by Laravel in the testing environment, so the
  `419` path is covered only by the client unit test, not by a backend test. Do a manual login from the running React app.
- Switching only the auth module to Laravel does not give working admin screens: `api/access.ts` (roles, managed organisation)
  still reads Supabase until Stage 3. Use it to verify the auth flow.
- Registering a taken email returns a 422 naming the email field (account enumeration through registration); forgot-password does not.
  Revisit if that matters for the product.
- Registration signs the user in, so the Login page's "Account created. You can sign in now." appears for someone already signed in.
- Changing the email address is not part of Stage 2 (needs its own verified flow). Login does not require a verified email yet;
  the `verified` gate belongs on the routes that need it.
- `/me` does not yet return memberships or organisation roles (Stage 3).

## Environment notes (this session)

Packagist is still unreachable. `composer install` worked by cloning from GitHub (about 25 minutes), then building the `dist` zips from
the cached mirrors (`git archive`) into `/root/composer-archives`. apt and npm now work, so MySQL came from apt; its root user uses
auth_socket, so `scripts/dev/db-up.sh` hangs waiting for TCP root (start it, then create the `sportified` user from the socket as in the
commands run this session). `storage/framework/{views,cache,sessions}` must exist (they are not in the zip).
