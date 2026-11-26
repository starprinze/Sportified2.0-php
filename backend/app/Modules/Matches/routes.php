<?php

use App\Modules\Auth\Http\Middleware\EnsureAccountActive;
use App\Modules\Matches\Http\Controllers\MatchController;
use App\Modules\Matches\Http\Controllers\PublicMatchController;
use Illuminate\Support\Facades\Route;

Route::middleware('throttle:120,1')->group(function () {
    Route::get('matches', [PublicMatchController::class, 'index'])->name('matches.index');
    Route::get('events/{event}/matches', [PublicMatchController::class, 'forEvent'])->name('events.matches.index');
});

Route::middleware(['auth:sanctum', EnsureAccountActive::class, 'tenant'])->prefix('organisations/{organisation}')->group(function () {
    Route::get('events/{event}/matches', [MatchController::class, 'index'])->name('organisation.matches.index');
    Route::post('events/{event}/matches', [MatchController::class, 'store'])->name('organisation.matches.store');
    Route::get('matches/{match}', [MatchController::class, 'show'])->name('organisation.matches.show');
    Route::get('matches/{match}/revisions', [MatchController::class, 'revisions'])->name('organisation.matches.revisions');
    Route::patch('matches/{match}', [MatchController::class, 'update'])->name('organisation.matches.update');
    Route::post('matches/{match}/start', [MatchController::class, 'start'])->name('organisation.matches.start');
    Route::put('matches/{match}/phase', [MatchController::class, 'phase'])->name('organisation.matches.phase');
    Route::put('matches/{match}/score', [MatchController::class, 'score'])->name('organisation.matches.score');
    Route::post('matches/{match}/finish', [MatchController::class, 'finish'])->name('organisation.matches.finish');
    Route::post('matches/{match}/correct', [MatchController::class, 'correct'])->name('organisation.matches.correct');
    Route::post('matches/{match}/cancel', [MatchController::class, 'cancel'])->name('organisation.matches.cancel');
    // DELETE last (route-matrix positive control runs in registration order).
    Route::delete('matches/{match}', [MatchController::class, 'destroy'])->name('organisation.matches.destroy');
    // Generation replaces upcoming fixtures, so it is registered after everything that addresses a seeded fixture.
    Route::post('events/{event}/fixtures', [MatchController::class, 'generate'])->name('organisation.fixtures.generate');
});
