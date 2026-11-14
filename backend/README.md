# Sportified API (Laravel)

API-only Laravel 13 service for the Sportified React app. Modular monolith, MySQL 8, Sanctum SPA (cookie) authentication,
Spatie Laravel Permission (organisation-level teams, from Stage 3). Architecture and staging: `../docs/phase2-architecture-plan.md`.

## Layout

```
app/Core/            shared kernel: tenancy (TenantContext, scope, middleware), audit log, HTTP errors, base model
app/Modules/         business modules (Organisations so far; each has Models, Actions, Http, Policies, Database/Migrations)
tests/Security/      cross-tenant harness and architecture rules  (read the file headers before adding a route)
tests/Support/       canary tenant tables/models/routes used only by the harness
```

## Run

```bash
cp .env.example .env && php artisan key:generate     # then set DB_* (MySQL 8)
composer install && php artisan migrate
php artisan serve                                    # http://localhost:8000, API under /api/v1
php artisan test                                     # Unit + Feature + Security suites
```

MySQL note: the audit-log triggers need `log_bin_trust_function_creators=1` (or SUPER) where binary logging is on.
OpenAPI document: `/docs/api.json` (local environment only).

## Tenancy rules (enforced by tests, not by convention)

1. Every organisation-owned model extends `App\Core\Tenancy\TenantModel`. Queries are scoped to the current organisation and
   **fail closed** (throw) when none is set.
2. Routes under `/api/v1/organisations/{organisation}/...` use middleware `tenant`. It verifies membership (or audited platform
   access), sets the context, and then **removes** the `{organisation}` parameter so handlers cannot read the untrusted URL id.
3. Never accept `organisation_id` from a client. Parent ids supplied by a client must be validated *inside* the tenant
   (`Rule::exists(...)->where('organisation_id', TenantContext::requireId())`); the composite foreign keys are the last line.
4. Every new tenant route must get a fixture in `tests/Security/RouteMatrixTest.php`; an unmapped route parameter fails the test.
5. Every tenant table needs `organisation_id` (NOT NULL, FK, index) and composite FKs to tenant parents (`SchemaLintTest`).
6. No raw `DB::` access, `withoutGlobalScopes`, unallowed `withoutTenancy`/`forceFill`, or `$request->all()` into a model (`ArchitectureTest`).
