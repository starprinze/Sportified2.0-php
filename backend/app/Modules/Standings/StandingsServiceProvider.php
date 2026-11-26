<?php

namespace App\Modules\Standings;

use App\Modules\Matches\Events\ResultRecorded;
use App\Modules\Standings\Listeners\SnapshotStandings;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\ServiceProvider;

/** Stage 7: per-sport standings, tie-breakers, recalculation and history. */
final class StandingsServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        $this->loadMigrationsFrom(__DIR__.'/Database/Migrations');
        Event::listen(ResultRecorded::class, SnapshotStandings::class);
        Route::middleware('api')->prefix('api/v1')->group(__DIR__.'/routes.php');
    }
}
