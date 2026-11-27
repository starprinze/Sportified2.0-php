<?php

namespace App\Modules\Exports;

use Illuminate\Support\Facades\Route;
use Illuminate\Support\ServiceProvider;

/** Stage 11: CSV / PDF exports (permission- and tenant-scoped). */
final class ExportServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        Route::middleware('api')->prefix('api/v1')->group(__DIR__.'/routes.php');
    }
}
