<?php

namespace App\Modules\Predictions;

use App\Modules\Matches\Events\ResultRecorded;
use App\Modules\Predictions\Listeners\SettleOnResult;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\ServiceProvider;

/** Stage 8: predictions, the append-only points ledger and per-event leaderboards. */
final class PredictionsServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        $this->loadMigrationsFrom(__DIR__.'/Database/Migrations');
        Event::listen(ResultRecorded::class, SettleOnResult::class);
        Route::middleware('api')->prefix('api/v1')->group(__DIR__.'/routes.php');
    }
}
