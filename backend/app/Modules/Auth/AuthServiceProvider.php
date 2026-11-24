<?php

namespace App\Modules\Auth;

use App\Modules\Auth\Console\MakeSuperAdminCommand;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\ServiceProvider;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password;

/** Stage 2: Sanctum SPA (cookie) authentication, accounts and platform roles. */
final class AuthServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->commands([MakeSuperAdminCommand::class]);
    }

    public function boot(): void
    {
        Password::defaults(function () {
            $rule = Password::min(10)->letters()->numbers();

            // The breached-password check calls an external API, so it only runs in production.
            return $this->app->isProduction() ? $rule->uncompromised() : $rule;
        });

        // The reset email links to the React app, which then posts the token to /auth/reset-password.
        ResetPassword::createUrlUsing(fn ($user, string $token) => rtrim((string) config('app.frontend_url'), '/')
            .'/reset-password?token='.$token.'&email='.urlencode($user->getEmailForPasswordReset()));

        $this->rateLimiters();

        Route::middleware('api')->prefix('api/v1')->group(__DIR__.'/routes.php');
    }

    private function rateLimiters(): void
    {
        $email = fn (Request $r) => Str::lower(trim((string) $r->input('email')));

        // Login: throttled per IP and, separately, per account (so a distributed attack on one account is also slowed).
        RateLimiter::for('auth-login', fn (Request $r) => [
            Limit::perMinute(30)->by('login-ip:'.$r->ip()),
            Limit::perMinute(10)->by('login-account:'.$email($r)),
            Limit::perMinute(5)->by('login-pair:'.$email($r).'|'.$r->ip()),
        ]);

        RateLimiter::for('auth-register', fn (Request $r) => Limit::perMinute(5)->by('register-ip:'.$r->ip()));

        // Anything that sends an email.
        RateLimiter::for('auth-email', fn (Request $r) => [
            Limit::perMinute(10)->by('email-ip:'.$r->ip()),
            Limit::perHour(6)->by('email-account:'.($r->user()?->getAuthIdentifier() ?? $email($r))),
        ]);
    }
}
