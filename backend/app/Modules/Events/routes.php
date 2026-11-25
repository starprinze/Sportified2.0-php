<?php

use App\Modules\Admin\Http\Middleware\EnsurePlatformAdmin;
use App\Modules\Auth\Http\Middleware\EnsureAccountActive;
use App\Modules\Events\Http\Controllers\AdminEventController;
use App\Modules\Events\Http\Controllers\EventAbilitiesController;
use App\Modules\Events\Http\Controllers\EventController;
use App\Modules\Events\Http\Controllers\PublicEventController;
use App\Modules\Events\Http\Controllers\SeasonCompetitionController;
use Illuminate\Support\Facades\Route;

// Public (no authentication): only published events, through the public resource allow-list.
Route::middleware('throttle:120,1')->group(function () {
    Route::get('sports', [PublicEventController::class, 'sports'])->name('sports.index');
    Route::get('events', [PublicEventController::class, 'index'])->name('events.index');
    Route::get('events/{event}', [PublicEventController::class, 'show'])->name('events.show');
});

Route::get('events/{event}/abilities', EventAbilitiesController::class)->middleware(['auth:sanctum', EnsureAccountActive::class])->name('events.abilities');

// Inside one organisation.
Route::middleware(['auth:sanctum', EnsureAccountActive::class, 'tenant'])->prefix('organisations/{organisation}')->group(function () {
    Route::get('events', [EventController::class, 'index'])->name('organisation.events.index');
    Route::post('events', [EventController::class, 'store'])->name('organisation.events.store');
    Route::get('events/{event}', [EventController::class, 'show'])->name('organisation.events.show');
    Route::patch('events/{event}', [EventController::class, 'update'])->name('organisation.events.update');
    Route::put('events/{event}/status', [EventController::class, 'setStatus'])->name('organisation.events.status');
    Route::put('events/{event}/visibility', [EventController::class, 'setVisibility'])->name('organisation.events.visibility');
    Route::delete('events/{event}', [EventController::class, 'destroy'])->name('organisation.events.destroy');

    Route::get('seasons', [SeasonCompetitionController::class, 'seasons'])->name('organisation.seasons.index');
    Route::post('seasons', [SeasonCompetitionController::class, 'storeSeason'])->name('organisation.seasons.store');
    Route::patch('seasons/{season}', [SeasonCompetitionController::class, 'updateSeason'])->name('organisation.seasons.update');
    Route::delete('seasons/{season}', [SeasonCompetitionController::class, 'destroySeason'])->name('organisation.seasons.destroy');

    Route::get('competitions', [SeasonCompetitionController::class, 'competitions'])->name('organisation.competitions.index');
    Route::post('competitions', [SeasonCompetitionController::class, 'storeCompetition'])->name('organisation.competitions.store');
    Route::patch('competitions/{competition}', [SeasonCompetitionController::class, 'updateCompetition'])->name('organisation.competitions.update');
    Route::delete('competitions/{competition}', [SeasonCompetitionController::class, 'destroyCompetition'])->name('organisation.competitions.destroy');
});

// Super Admin.
Route::middleware(['auth:sanctum', EnsureAccountActive::class, EnsurePlatformAdmin::class, 'throttle:60,1'])->prefix('admin')->name('admin.')->group(function () {
    Route::get('events', [AdminEventController::class, 'index'])->name('events.index');
    Route::post('events', [AdminEventController::class, 'store'])->name('events.store');
    Route::get('sports', [AdminEventController::class, 'sports'])->name('sports.index');
    Route::put('sports/{sport}', [AdminEventController::class, 'saveSport'])->name('sports.save');
});
