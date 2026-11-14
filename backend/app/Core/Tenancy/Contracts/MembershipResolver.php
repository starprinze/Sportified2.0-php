<?php

namespace App\Core\Tenancy\Contracts;

use App\Models\User;

interface MembershipResolver
{
    /** True when the user is an ACTIVE member of the organisation (the organisation must also be active). */
    public function isActiveMember(User $user, string $organisationId): bool;
}
