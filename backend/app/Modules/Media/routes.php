<?php

use App\Modules\Auth\Http\Middleware\EnsureAccountActive;
use App\Modules\Media\Http\Controllers\MediaController;
use App\Modules\Media\Http\Controllers\StreamController;
use Illuminate\Support\Facades\Route;

Route::middleware('throttle:120,1')->group(function () {
    Route::get('events/{event}/media', [MediaController::class, 'publicIndex'])->name('events.media.index');
    Route::get('media/counts', [MediaController::class, 'publicCounts'])->name('media.counts');
    Route::get('events/{event}/streams', [StreamController::class, 'publicForEvent'])->name('events.streams.index');
    Route::get('streams', [StreamController::class, 'publicForMatches'])->name('streams.index');
});

Route::middleware(['auth:sanctum', EnsureAccountActive::class, 'tenant'])->prefix('organisations/{organisation}')->group(function () {
    Route::get('events/{event}/media', [MediaController::class, 'index'])->name('organisation.media.index');
    Route::post('events/{event}/media/ticket', [MediaController::class, 'ticket'])->middleware('throttle:30,1')->name('organisation.media.ticket');
    Route::post('events/{event}/media', [MediaController::class, 'store'])->name('organisation.media.store');
    Route::patch('media/{media}', [MediaController::class, 'update'])->name('organisation.media.update');

    Route::get('events/{event}/streams', [StreamController::class, 'index'])->name('organisation.streams.index');
    Route::get('matches/{match}/stream', [StreamController::class, 'show'])->name('organisation.streams.show');
    Route::put('matches/{match}/stream', [StreamController::class, 'save'])->name('organisation.streams.save');
    // DELETE last.
    Route::delete('media/{media}', [MediaController::class, 'destroy'])->name('organisation.media.destroy');
    Route::delete('streams/{stream}', [StreamController::class, 'destroy'])->name('organisation.streams.destroy');
});
