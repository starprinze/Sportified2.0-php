<?php

namespace App\Modules\Engagement;

use Illuminate\Support\Facades\Route;
use Illuminate\Support\ServiceProvider;

/** Stage 12: live commentary and anonymous emoji reactions. */
final class EngagementServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        $this->loadMigrationsFrom(__DIR__.'/Database/Migrations');
        Route::middleware('api')->prefix('api/v1')->group(__DIR__.'/routes.php');
    }
}
