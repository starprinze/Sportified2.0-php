<?php

use App\Modules\Auth\Http\Middleware\EnsureAccountActive;
use App\Modules\Organisations\Http\Controllers\AccessController;
use App\Modules\Organisations\Http\Controllers\ApplicationController;
use App\Modules\Organisations\Http\Controllers\MemberController;
use App\Modules\Organisations\Http\Controllers\OrganisationController;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth:sanctum', EnsureAccountActive::class])->group(function () {
    Route::get('me/access', AccessController::class)->name('me.access');

    Route::get('organisation-applications/mine', [ApplicationController::class, 'mine'])->name('applications.mine');
    Route::post('organisation-applications', [ApplicationController::class, 'store'])->middleware('throttle:5,60')->name('applications.store');
    Route::put('organisation-applications/{application}', [ApplicationController::class, 'resubmit'])->name('applications.resubmit');
    Route::post('organisation-applications/{application}/withdraw', [ApplicationController::class, 'withdraw'])->name('applications.withdraw');
});

// Everything below is inside ONE organisation: `tenant` verifies membership and fixes the tenant context.
Route::middleware(['auth:sanctum', EnsureAccountActive::class, 'tenant'])->prefix('organisations/{organisation}')->group(function () {
    Route::get('/', [OrganisationController::class, 'show'])->name('organisation.show');
    Route::patch('/', [OrganisationController::class, 'update'])->name('organisation.update');

    Route::get('members', [MemberController::class, 'index'])->name('organisation.members.index');
    Route::post('members', [MemberController::class, 'store'])->name('organisation.members.store');
    Route::patch('members/{member}', [MemberController::class, 'update'])->name('organisation.members.update');
    Route::delete('members/{member}', [MemberController::class, 'destroy'])->name('organisation.members.destroy');
});
