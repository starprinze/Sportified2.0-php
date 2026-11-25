<?php

namespace App\Modules\Permissions;

use App\Core\Tenancy\TenantContext;
use App\Models\User;
use App\Modules\Permissions\Console\SyncRolesCommand;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\ServiceProvider;

final class PermissionsServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->commands([SyncRolesCommand::class]);
    }

    public function boot(): void
    {
        $this->loadMigrationsFrom(__DIR__.'/Database/Migrations');

        // A platform admin acting inside an organisation (which the tenant middleware flags and audits) may do anything
        // there. Outside that flagged path there is no bypass at all.
        Gate::before(function ($user, string $ability) {
            return $user instanceof User && $user->isPlatformAdmin() && app(TenantContext::class)->platformAccess() ? true : null;
        });
    }
}
