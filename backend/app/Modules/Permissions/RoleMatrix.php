<?php

namespace App\Modules\Permissions;

use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

/**
 * THE role matrix (docs/phase2-architecture-plan.md section 4). Role definitions are global and shared by every
 * organisation; which role a user holds in which organisation is stored per organisation (model_has_roles).
 * `sync()` is idempotent and runs from a migration and from `php artisan sportified:sync-roles`.
 */
final class RoleMatrix
{
    public const GUARD = 'web';

    public const OWNER = 'owner';

    /** Roles, most powerful first. */
    public const ROLES = ['owner', 'organiser', 'staff', 'referee', 'media', 'volunteer', 'viewer'];

    public const ORG_SETTINGS = 'org.settings';

    public const ORG_DELETE = 'org.delete';

    public const MEMBERS_MANAGE = 'members.manage';

    public const EVENTS_MANAGE = 'events.manage';

    public const TEAMS_MANAGE = 'teams.manage';

    public const FIXTURES_MANAGE = 'fixtures.manage';

    public const MATCHES_SCORE = 'matches.score';

    public const COMMENTARY_MANAGE = 'commentary.manage';

    public const MEDIA_MANAGE = 'media.manage';

    public const NOTIFICATIONS_PUBLISH = 'notifications.publish';

    public const ANALYTICS_VIEW = 'analytics.view';

    /** @return array<string, list<string>> role => permissions */
    public static function matrix(): array
    {
        $manage = [self::EVENTS_MANAGE, self::TEAMS_MANAGE, self::FIXTURES_MANAGE, self::MATCHES_SCORE, self::COMMENTARY_MANAGE,
            self::MEDIA_MANAGE, self::NOTIFICATIONS_PUBLISH, self::ANALYTICS_VIEW];

        return [
            'owner' => [self::ORG_SETTINGS, self::ORG_DELETE, self::MEMBERS_MANAGE, ...$manage],
            'organiser' => [self::ORG_SETTINGS, self::MEMBERS_MANAGE, ...$manage],
            'staff' => $manage,
            'referee' => [self::MATCHES_SCORE, self::COMMENTARY_MANAGE],
            'media' => [self::MEDIA_MANAGE],
            'volunteer' => [self::COMMENTARY_MANAGE],
            'viewer' => [self::ANALYTICS_VIEW],
        ];
    }

    /** @return list<string> */
    public static function permissions(): array
    {
        return array_values(array_unique(array_merge(...array_values(self::matrix()))));
    }

    public static function sync(): void
    {
        $registrar = app(PermissionRegistrar::class);
        $previousTeam = $registrar->getPermissionsTeamId();
        $registrar->setPermissionsTeamId(null); // definitions are global

        foreach (self::permissions() as $name) {
            Permission::findOrCreate($name, self::GUARD);
        }
        foreach (self::matrix() as $roleName => $permissions) {
            Role::findOrCreate($roleName, self::GUARD)->syncPermissions($permissions);
        }

        $registrar->forgetCachedPermissions();
        $registrar->setPermissionsTeamId($previousTeam);
    }
}
