<?php

use App\Modules\Auth\Http\Middleware\EnsureAccountActive;
use App\Modules\Standings\Http\Controllers\StandingsController;
use Illuminate\Support\Facades\Route;

Route::get('events/{event}/standings', [StandingsController::class, 'publicShow'])->middleware('throttle:120,1')->name('events.standings');

Route::middleware(['auth:sanctum', EnsureAccountActive::class, 'tenant'])->prefix('organisations/{organisation}')->group(function () {
    Route::get('events/{event}/standings', [StandingsController::class, 'show'])->name('organisation.standings.show');
    Route::get('events/{event}/standings/history', [StandingsController::class, 'history'])->name('organisation.standings.history');
    Route::post('events/{event}/standings/recalculate', [StandingsController::class, 'recalculate'])->name('organisation.standings.recalculate');
});
