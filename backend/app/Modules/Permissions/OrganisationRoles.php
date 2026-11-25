<?php

namespace App\Modules\Permissions;

use App\Models\User;
use Closure;
use Spatie\Permission\PermissionRegistrar;

/** Reads and writes who holds which role in which organisation. Every call names the organisation explicitly. */
final class OrganisationRoles
{
    public function __construct(private readonly PermissionRegistrar $registrar) {}

    /** Run $callback with Spatie acting for one organisation, then restore whatever was set before. */
    public function in(string $organisationId, Closure $callback): mixed
    {
        $previous = $this->registrar->getPermissionsTeamId();
        $this->registrar->setPermissionsTeamId($organisationId);
        try {
            return $callback();
        } finally {
            $this->registrar->setPermissionsTeamId($previous);
        }
    }

    public function roleOf(User $user, string $organisationId): ?string
    {
        return $this->in($organisationId, fn () => $user->unsetRelation('roles')->roles()->first()?->name);
    }

    /** One role per member per organisation. The database refuses it if the user is not a member. */
    public function assign(User $user, string $organisationId, string $role): void
    {
        abort_unless(in_array($role, RoleMatrix::ROLES, true), 422, 'Unknown role.');
        $this->in($organisationId, function () use ($user, $role) {
            $user->unsetRelation('roles');
            $user->syncRoles([$role]);
        });
    }

    public function ownerCount(string $organisationId): int
    {
        return $this->in($organisationId, fn () => User::role(RoleMatrix::OWNER)->count());
    }
}
