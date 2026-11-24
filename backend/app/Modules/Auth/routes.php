<?php

use App\Modules\Auth\Http\Controllers\EmailVerificationController;
use App\Modules\Auth\Http\Controllers\LoginController;
use App\Modules\Auth\Http\Controllers\LogoutController;
use App\Modules\Auth\Http\Controllers\MeController;
use App\Modules\Auth\Http\Controllers\PasswordResetController;
use App\Modules\Auth\Http\Controllers\RegisterController;
use App\Modules\Auth\Http\Middleware\EnsureAccountActive;
use Illuminate\Support\Facades\Route;

// Served under /api/v1. The CSRF cookie comes from Sanctum's own GET /sanctum/csrf-cookie (outside /api/v1).

Route::prefix('auth')->group(function () {
    Route::post('register', RegisterController::class)->middleware('throttle:auth-register')->name('auth.register');
    Route::post('login', LoginController::class)->middleware('throttle:auth-login')->name('auth.login');
    Route::post('forgot-password', [PasswordResetController::class, 'send'])->middleware('throttle:auth-email')->name('auth.forgot-password');
    Route::post('reset-password', [PasswordResetController::class, 'reset'])->middleware('throttle:auth-login')->name('auth.reset-password');

    // Opened from the email, so it carries no session: authorised by the signed URL and the hash.
    Route::get('email/verify/{id}/{hash}', EmailVerificationController::class)->middleware(['signed', 'throttle:auth-email'])->name('verification.verify');
});

Route::middleware(['auth:sanctum', EnsureAccountActive::class])->group(function () {
    Route::post('auth/logout', LogoutController::class)->name('auth.logout');
    Route::post('auth/email/resend', [EmailVerificationController::class, 'resend'])->middleware('throttle:auth-email')->name('auth.email.resend');

    Route::get('me', [MeController::class, 'show'])->name('me.show');
    Route::patch('me/profile', [MeController::class, 'updateProfile'])->name('me.profile');
    Route::put('me/password', [MeController::class, 'updatePassword'])->name('me.password');
});
