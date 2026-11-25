<?php

use App\Modules\Auth\Http\Middleware\EnsureAccountActive;
use App\Modules\Teams\Http\Controllers\PublicTeamController;
use App\Modules\Teams\Http\Controllers\TeamController;
use Illuminate\Support\Facades\Route;

Route::middleware('throttle:120,1')->group(function () {
    Route::get('teams/{entry}', [PublicTeamController::class, 'profile'])->name('teams.profile');
    Route::get('events/{event}/teams', [PublicTeamController::class, 'index'])->name('events.teams.index');
    Route::get('events/{event}/teams/{entry}', [PublicTeamController::class, 'show'])->name('events.teams.show');
});

Route::middleware(['auth:sanctum', EnsureAccountActive::class, 'tenant'])->prefix('organisations/{organisation}')->group(function () {
    Route::get('teams', [TeamController::class, 'teams'])->name('organisation.teams.index');
    Route::patch('teams/{team}', [TeamController::class, 'updateTeam'])->name('organisation.teams.update');
    Route::get('players', [TeamController::class, 'players'])->name('organisation.players.index');

    Route::get('events/{event}/entries', [TeamController::class, 'entries'])->name('organisation.entries.index');
    Route::post('events/{event}/entries', [TeamController::class, 'storeEntry'])->name('organisation.entries.store');
    Route::patch('entries/{entry}', [TeamController::class, 'updateEntry'])->name('organisation.entries.update');
    Route::put('entries/{entry}/status', [TeamController::class, 'setEntryStatus'])->name('organisation.entries.status');
    Route::get('entries/{entry}/roster', [TeamController::class, 'roster'])->name('organisation.roster.index');
    Route::post('entries/{entry}/roster', [TeamController::class, 'addPlayer'])->name('organisation.roster.store');
    Route::patch('roster/{row}', [TeamController::class, 'updatePlayer'])->name('organisation.roster.update');
    Route::post('roster/{row}/transfer', [TeamController::class, 'transferPlayer'])->name('organisation.roster.transfer');
    // DELETE routes last: the route-matrix positive control runs routes in registration order.
    Route::delete('roster/{row}', [TeamController::class, 'removePlayer'])->name('organisation.roster.destroy');
    Route::delete('entries/{entry}', [TeamController::class, 'destroyEntry'])->name('organisation.entries.destroy');
});
