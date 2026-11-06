# Phase 2 build environment: status and how to resume

## Verified toolchain (this sandbox)

| Tool | Result |
|---|---|
| PHP | 8.3.6 installed from Ubuntu's archive, with bcmath, ctype, curl, fileinfo, gd, intl, json, mbstring, openssl, pdo_mysql, tokenizer, xml, zip |
| Composer | 2.7.1 installed from Ubuntu's archive |
| MySQL | 8.0.46 installed and running (utf8mb4, InnoDB); start it with `scripts/dev/db-up.sh` (no systemd here) |
| Node / npm / git | present |

## Blocker: Composer cannot reach Packagist

Exact failure (`composer create-project laravel/laravel`):

```
curl error 6 while downloading https://repo.packagist.org/packages.json: Could not resolve host: repo.packagist.org
```

DNS resolution for `repo.packagist.org`, `packagist.org` and `getcomposer.org` fails inside the sandbox (allow-list). GitHub
(`github.com`, `codeload.github.com`) is reachable. Separately, the unauthenticated GitHub API quota is exhausted
(`0 of 60` requests left), which matters because Packagist points most package downloads at `api.github.com`.

**To resolve (settings change only):**
1. Add `repo.packagist.org` and `packagist.org` to the environment's allowed domains (Settings, network access).
   `packagist.org` is needed for Composer's security-advisory audit; `repo.packagist.org` for package metadata.
2. Nothing else is required: I will install with `--prefer-install=source` (git clones from `github.com`, already allowed), so no
   GitHub token is needed. If you would rather supply a read-only GitHub token via an environment variable (`COMPOSER_AUTH`),
   installs are faster, but it is optional.
3. Start a new message in this conversation after changing the setting.

## What happens after it is unblocked (Stage 1, backend half)

```bash
export COMPOSER_ALLOW_SUPERUSER=1
scripts/dev/db-up.sh
composer create-project laravel/laravel backend --prefer-install=source
cd backend && composer require laravel/sanctum spatie/laravel-permission dedoc/scramble --prefer-install=source
composer require --dev pestphp/pest pestphp/pest-plugin-arch larastan/larastan laravel/pint --prefer-install=source
```

then the tenancy kernel, the audit core, and the cross-tenant test harness with canary models, run with `php artisan test`, before any
business module (see `docs/phase2-architecture-plan.md`, sections 4 and 11). Stage 1 is **not complete** until those tests pass here.
