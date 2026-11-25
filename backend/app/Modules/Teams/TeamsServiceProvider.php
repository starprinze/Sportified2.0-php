<?php

namespace App\Modules\Teams;

use Illuminate\Support\Facades\Route;
use Illuminate\Support\ServiceProvider;

/** Stage 5: teams, event entries, players and rosters. */
final class TeamsServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        $this->loadMigrationsFrom(__DIR__.'/Database/Migrations');
        Route::middleware('api')->prefix('api/v1')->group(__DIR__.'/routes.php');
    }
}
