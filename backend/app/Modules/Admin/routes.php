<?php

use App\Modules\Admin\Http\Controllers\AdminApplicationController;
use App\Modules\Admin\Http\Controllers\AdminAuditLogController;
use App\Modules\Admin\Http\Controllers\AdminOrganisationController;
use App\Modules\Admin\Http\Controllers\AdminUserController;
use App\Modules\Admin\Http\Middleware\EnsurePlatformAdmin;
use App\Modules\Auth\Http\Middleware\EnsureAccountActive;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth:sanctum', EnsureAccountActive::class, EnsurePlatformAdmin::class, 'throttle:60,1'])->prefix('admin')->name('admin.')->group(function () {
    Route::get('organisations', [AdminOrganisationController::class, 'index'])->name('organisations.index');
    Route::post('organisations', [AdminOrganisationController::class, 'store'])->name('organisations.store');
    Route::delete('organisations/{organisation}', [AdminOrganisationController::class, 'destroy'])->name('organisations.destroy');
    Route::post('organisations/{organisation}/members', [AdminOrganisationController::class, 'addMember'])->name('organisations.members.add');

    Route::get('applications', [AdminApplicationController::class, 'index'])->name('applications.index');
    Route::post('applications/{application}/approve', [AdminApplicationController::class, 'approve'])->name('applications.approve');
    Route::post('applications/{application}/reject', [AdminApplicationController::class, 'reject'])->name('applications.reject');
    Route::post('applications/{application}/request-info', [AdminApplicationController::class, 'requestInfo'])->name('applications.info');

    Route::get('users', [AdminUserController::class, 'index'])->name('users.index');
    Route::put('users/{user}/platform-role', [AdminUserController::class, 'setPlatformRole'])->name('users.platform-role');
    Route::put('users/{user}/disabled', [AdminUserController::class, 'setDisabled'])->name('users.disabled');
    Route::post('users/{user}/password-reset', [AdminUserController::class, 'sendPasswordReset'])->name('users.password-reset');
    Route::delete('users/{user}', [AdminUserController::class, 'destroy'])->name('users.destroy');

    Route::get('audit-logs', AdminAuditLogController::class)->name('audit-logs');
});
