<?php

use App\Modules\Auth\Http\Middleware\EnsureAccountActive;
use App\Modules\Exports\Http\Controllers\ExportController;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth:sanctum', EnsureAccountActive::class, 'tenant', 'throttle:20,1'])->prefix('organisations/{organisation}')->group(function () {
    Route::get('events/{event}/export', [ExportController::class, 'event'])->name('organisation.events.export');
});
