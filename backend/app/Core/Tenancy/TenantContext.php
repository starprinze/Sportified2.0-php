<?php

namespace App\Core\Tenancy;

use App\Core\Tenancy\Exceptions\MissingTenantContext;
use Closure;

/**
 * The organisation the current request/job acts for.
 *
 * Set ONLY by trusted code: the `tenant` middleware (after verifying membership), queue job middleware, or tests.
 * It is never derived from request input directly. Bound as a scoped singleton so it cannot outlive a request or job.
 */
final class TenantContext
{
    private ?string $organisationId = null;

    private bool $platformAccess = false;

    private int $bypassDepth = 0;

    public function set(string $organisationId, bool $platformAccess = false): void
    {
        $this->organisationId = $organisationId;
        $this->platformAccess = $platformAccess;
    }

    public function id(): ?string
    {
        return $this->organisationId;
    }

    public function requireId(string $what = 'a tenant-owned model'): string
    {
        return $this->organisationId ?? throw MissingTenantContext::for($what);
    }

    /** True when access was granted by platform (Super Admin) privilege rather than by membership. Always audited. */
    public function platformAccess(): bool
    {
        return $this->platformAccess;
    }

    public function isBypassed(): bool
    {
        return $this->bypassDepth > 0;
    }

    public function clear(): void
    {
        $this->organisationId = null;
        $this->platformAccess = false;
        $this->bypassDepth = 0;
    }

    /** Run code as an organisation (jobs, seeders, console commands) and restore the previous state afterwards. */
    public function runAs(string $organisationId, Closure $callback): mixed
    {
        $previous = [$this->organisationId, $this->platformAccess];
        $this->set($organisationId);
        try {
            return $callback();
        } finally {
            [$this->organisationId, $this->platformAccess] = $previous;
        }
    }

    /**
     * Deliberately query across tenants. Allowed ONLY in the allow-listed places checked by
     * tests/Security/ArchitectureTest.php (public read queries, platform reporting). `$reason` documents why.
     */
    public function withoutTenancy(string $reason, Closure $callback): mixed
    {
        $this->bypassDepth++;
        try {
            return $callback();
        } finally {
            $this->bypassDepth--;
        }
    }
}
