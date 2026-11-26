<?php

use App\Modules\Auth\Http\Middleware\EnsureAccountActive;
use App\Modules\Predictions\Http\Controllers\LeaderboardController;
use App\Modules\Predictions\Http\Controllers\PredictionController;
use Illuminate\Support\Facades\Route;

Route::middleware('throttle:120,1')->group(function () {
    Route::get('events/{event}/leaderboard', [LeaderboardController::class, 'publicShow'])->name('events.leaderboard');
    Route::get('events/{event}/predictions/count', [PredictionController::class, 'count'])->name('events.predictions.count');
});

// Signed-in users only; the user is always the authenticated one, never taken from the request.
Route::middleware(['auth:sanctum', EnsureAccountActive::class, 'throttle:60,1'])->group(function () {
    Route::get('events/{event}/predictions/mine', [PredictionController::class, 'mine'])->name('events.predictions.mine');
    Route::get('matches/{match}/prediction', [PredictionController::class, 'show'])->name('matches.prediction.show');
    Route::put('matches/{match}/prediction', [PredictionController::class, 'save'])->name('matches.prediction.save');
    Route::delete('matches/{match}/prediction', [PredictionController::class, 'clear'])->name('matches.prediction.clear');
});

Route::middleware(['auth:sanctum', EnsureAccountActive::class, 'tenant'])->prefix('organisations/{organisation}')->group(function () {
    Route::get('events/{event}/leaderboard', [LeaderboardController::class, 'show'])->name('organisation.leaderboard.show');
});
