<?php

namespace App\Core\Tenancy\Exceptions;

use LogicException;

/** A tenant-owned model was used while no organisation was established. This is a programming error and fails closed. */
final class MissingTenantContext extends LogicException
{
    public static function for(string $what): self
    {
        return new self("No tenant context is set while using {$what}. Resolve an organisation first (middleware 'tenant', TenantContext::runAs) or, for audited cross-tenant code only, TenantContext::withoutTenancy().");
    }
}
