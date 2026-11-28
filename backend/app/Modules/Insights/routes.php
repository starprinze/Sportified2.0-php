<?php

use App\Modules\Admin\Http\Middleware\EnsurePlatformAdmin;
use App\Modules\Auth\Http\Middleware\EnsureAccountActive;
use App\Modules\Insights\Http\Controllers\InsightsController;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth:sanctum', EnsureAccountActive::class, 'throttle:60,1'])->group(function () {
    Route::get('me/overview', [InsightsController::class, 'mine'])->name('me.overview');
    Route::get('admin/overview', [InsightsController::class, 'platform'])->middleware(EnsurePlatformAdmin::class)->name('admin.overview');
});

Route::middleware(['auth:sanctum', EnsureAccountActive::class, 'tenant'])->prefix('organisations/{organisation}')->group(function () {
    Route::get('overview', [InsightsController::class, 'organisation'])->name('organisation.overview');
});
