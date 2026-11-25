<?php

namespace App\Modules\Settings;

use App\Modules\Admin\Http\Middleware\EnsurePlatformAdmin;
use App\Modules\Auth\Http\Middleware\EnsureAccountActive;
use App\Modules\Settings\Http\SettingsController;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\ServiceProvider;

final class SettingsServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        Route::middleware('api')->prefix('api/v1')->group(function () {
            Route::get('settings/public', [SettingsController::class, 'publicValues'])->middleware('throttle:120,1')->name('settings.public');
            Route::put('admin/settings', [SettingsController::class, 'save'])
                ->middleware(['auth:sanctum', EnsureAccountActive::class, EnsurePlatformAdmin::class, 'throttle:60,1'])->name('admin.settings.save');
        });
    }
}
