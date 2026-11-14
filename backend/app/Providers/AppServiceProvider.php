<?php

namespace App\Providers;

use App\Core\Tenancy\TenantContext;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        // Scoped: one instance per request/job, so tenant context can never leak between them.
        $this->app->scoped(TenantContext::class);
    }

    public function boot(): void
    {
        // Fail loudly in development and tests when code tries to set an attribute that is not mass-assignable
        // (for example a forged organisation_id). In production such attributes are discarded.
        Model::preventSilentlyDiscardingAttributes(! $this->app->isProduction());

        // Canary tables/models used only by the cross-tenant security harness.
        if ($this->app->environment('testing')) {
            $this->loadMigrationsFrom(base_path('tests/Support/Migrations'));
        }
    }
}
