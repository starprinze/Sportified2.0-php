<?php

use App\Modules\Auth\Http\Middleware\EnsureAccountActive;
use App\Modules\Notifications\Http\Controllers\AnnouncementController;
use App\Modules\Notifications\Http\Controllers\InboxController;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth:sanctum', EnsureAccountActive::class, 'throttle:60,1'])->group(function () {
    Route::get('me/notifications', [InboxController::class, 'index'])->name('me.notifications.index');
    Route::get('me/notifications/unread-count', [InboxController::class, 'unreadCount'])->name('me.notifications.unread');
    Route::post('me/notifications/read', [InboxController::class, 'markRead'])->name('me.notifications.read');
    Route::post('me/notifications/read-all', [InboxController::class, 'markAllRead'])->name('me.notifications.readAll');
    Route::get('me/notification-preferences', [InboxController::class, 'preferences'])->name('me.preferences.show');
    Route::put('me/notification-preferences', [InboxController::class, 'updatePreferences'])->name('me.preferences.update');
    Route::get('me/follows', [InboxController::class, 'follows'])->name('me.follows');
    Route::put('events/{event}/follow', [InboxController::class, 'follow'])->name('events.follow');
    Route::delete('events/{event}/follow', [InboxController::class, 'unfollow'])->name('events.unfollow');
});

Route::middleware(['auth:sanctum', EnsureAccountActive::class, 'tenant'])->prefix('organisations/{organisation}')->group(function () {
    Route::get('announcements', [AnnouncementController::class, 'index'])->name('organisation.announcements.index');
    Route::post('announcements', [AnnouncementController::class, 'store'])->name('organisation.announcements.store');
    // DELETE routes last (the matrix positive control runs in registration order); the bulk clear is the very last.
    Route::delete('announcements/{announcement}', [AnnouncementController::class, 'destroy'])->name('organisation.announcements.destroy');
    Route::delete('announcements', [AnnouncementController::class, 'clear'])->name('organisation.announcements.clear');
});
