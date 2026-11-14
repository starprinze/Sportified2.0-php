<?php

namespace App\Modules\Organisations;

use App\Core\Tenancy\Contracts\MembershipResolver;
use App\Models\User;
use App\Modules\Organisations\Models\Membership;

final class EloquentMembershipResolver implements MembershipResolver
{
    public function isActiveMember(User $user, string $organisationId): bool
    {
        return $user->disabled_at === null
            && Membership::query()
                ->where('organisation_id', $organisationId)
                ->where('user_id', $user->getKey())
                ->where('status', 'active')
                ->whereHas('organisation', fn ($q) => $q->where('status', 'active'))
                ->exists();
    }
}
