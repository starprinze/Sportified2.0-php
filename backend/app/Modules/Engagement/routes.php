<?php

use App\Modules\Auth\Http\Middleware\EnsureAccountActive;
use App\Modules\Engagement\Http\Controllers\EngagementController;
use Illuminate\Support\Facades\Route;

Route::get('matches/{match}/commentary', [EngagementController::class, 'publicCommentary'])->middleware('throttle:120,1')->name('matches.commentary');
Route::get('matches/{match}/reactions', [EngagementController::class, 'publicReactions'])->middleware('throttle:120,1')->name('matches.reactions');
Route::post('matches/{match}/reactions', [EngagementController::class, 'react'])->middleware('throttle:30,1')->name('matches.react');

Route::middleware(['auth:sanctum', EnsureAccountActive::class, 'tenant'])->prefix('organisations/{organisation}')->group(function () {
    Route::get('matches/{match}/commentary', [EngagementController::class, 'index'])->name('organisation.commentary.index');
    Route::post('matches/{match}/commentary', [EngagementController::class, 'store'])->name('organisation.commentary.store');
    Route::delete('commentary/{item}', [EngagementController::class, 'destroy'])->name('organisation.commentary.destroy');
});
