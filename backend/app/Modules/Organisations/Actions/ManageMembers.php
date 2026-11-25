<?php

namespace App\Modules\Organisations\Actions;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiProblem;
use App\Models\User;
use App\Modules\Organisations\Models\Membership;
use App\Modules\Permissions\OrganisationRoles;
use App\Modules\Permissions\RoleMatrix;
use Illuminate\Support\Facades\DB;

/**
 * Membership and role changes inside ONE organisation. The organisation id is always supplied by trusted code
 * (tenant context or an admin route), never read from a request body. Rules:
 *  - only owners (or platform admins) may grant, change or remove the owner role;
 *  - an organisation always keeps at least one owner.
 */
final class ManageMembers
{
    public function __construct(private readonly OrganisationRoles $roles, private readonly AuditLogger $audit) {}

    public function add(string $organisationId, User $actor, User $target, string $role): Membership
    {
        $this->guardRole($organisationId, $actor, null, $role);

        return DB::transaction(function () use ($organisationId, $target, $role) {
            $membership = Membership::where('organisation_id', $organisationId)->where('user_id', $target->id)->first();
            if ($membership && $membership->status === 'active') {
                throw new ApiProblem(422, 'already_member', 'That person is already a member.');
            }
            $membership ??= new Membership;
            $membership->organisation_id = $organisationId;
            $membership->user_id = $target->id;
            $membership->status = 'active';
            $membership->save();

            $this->roles->assign($target, $organisationId, $role);
            $this->audit->record('membership.added', $membership, ['user_id' => $target->id, 'role' => $role], $organisationId);

            return $membership;
        });
    }

    public function changeRole(string $organisationId, User $actor, Membership $membership, string $role): void
    {
        $target = $membership->user;
        $current = $this->roles->roleOf($target, $organisationId);
        $this->guardRole($organisationId, $actor, $current, $role);
        $this->guardLastOwner($organisationId, $current, $role);

        DB::transaction(function () use ($organisationId, $target, $role, $current, $membership) {
            $this->roles->assign($target, $organisationId, $role);
            $this->audit->record('membership.role_changed', $membership, ['user_id' => $target->id, 'from' => $current, 'to' => $role], $organisationId);
        });
    }

    public function remove(string $organisationId, User $actor, Membership $membership): void
    {
        $current = $this->roles->roleOf($membership->user, $organisationId);
        $this->guardRole($organisationId, $actor, $current, null);
        $this->guardLastOwner($organisationId, $current, null);

        DB::transaction(function () use ($organisationId, $membership, $current) {
            $this->audit->record('membership.removed', $membership, ['user_id' => $membership->user_id, 'role' => $current], $organisationId);
            $membership->delete(); // the role assignment goes with it (composite foreign key, cascade)
        });
    }

    /** $from = role being replaced/removed (null when adding), $to = role being granted (null when removing). */
    private function guardRole(string $organisationId, User $actor, ?string $from, ?string $to): void
    {
        if ($to !== null && ! in_array($to, RoleMatrix::ROLES, true)) {
            throw new ApiProblem(422, 'unknown_role', 'Unknown role.');
        }
        $touchesOwner = $from === RoleMatrix::OWNER || $to === RoleMatrix::OWNER;
        if ($touchesOwner && ! $this->actorIsOwner($organisationId, $actor)) {
            throw new ApiProblem(403, 'owner_only', 'Only an owner can grant, change or remove the owner role.');
        }
    }

    private function actorIsOwner(string $organisationId, User $actor): bool
    {
        return $actor->isPlatformAdmin() // admin routes are audited explicitly
            || $this->roles->roleOf($actor, $organisationId) === RoleMatrix::OWNER;
    }

    private function guardLastOwner(string $organisationId, ?string $from, ?string $to): void
    {
        if ($from === RoleMatrix::OWNER && $to !== RoleMatrix::OWNER && $this->roles->ownerCount($organisationId) <= 1) {
            throw new ApiProblem(422, 'last_owner', 'An organisation must keep at least one owner. Make someone else an owner first.');
        }
    }
}
