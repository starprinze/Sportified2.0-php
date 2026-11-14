<?php

namespace App\Core\Tenancy\Jobs;

use App\Core\Tenancy\TenantContext;
use Closure;

/**
 * Queue job middleware: re-establishes the tenant context a job was dispatched for.
 *
 * Jobs must carry the organisation id explicitly (never rely on ambient request state) and return
 * `[new RunsForOrganisation($this->organisationId)]` from middleware(). A job without it fails closed on its first
 * tenant-model query.
 */
final class RunsForOrganisation
{
    public function __construct(private readonly string $organisationId) {}

    public function handle(object $job, Closure $next): mixed
    {
        return app(TenantContext::class)->runAs($this->organisationId, fn () => $next($job));
    }
}
