<?php

namespace App\Modules\Events;

use App\Modules\Events\Console\SyncSportsCommand;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\ServiceProvider;

/** Stage 4: sports registry, seasons, competitions, events and their lifecycle. */
final class EventsServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->commands([SyncSportsCommand::class]);
    }

    public function boot(): void
    {
        $this->loadMigrationsFrom(__DIR__.'/Database/Migrations');
        Route::middleware('api')->prefix('api/v1')->group(__DIR__.'/routes.php');
    }
}
