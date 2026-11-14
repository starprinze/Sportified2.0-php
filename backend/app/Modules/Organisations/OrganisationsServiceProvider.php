<?php

namespace App\Modules\Organisations;

use App\Core\Tenancy\Contracts\MembershipResolver;
use Illuminate\Support\ServiceProvider;

final class OrganisationsServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->bind(MembershipResolver::class, EloquentMembershipResolver::class);
    }

    public function boot(): void
    {
        $this->loadMigrationsFrom(__DIR__.'/Database/Migrations');
    }
}
