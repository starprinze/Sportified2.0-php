<?php

namespace App\Modules\Insights;

use Illuminate\Support\Facades\Route;
use Illuminate\Support\ServiceProvider;

/** Stage 12: dashboard and profile aggregates. */
final class InsightsServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        Route::middleware('api')->prefix('api/v1')->group(__DIR__.'/routes.php');
    }
}
