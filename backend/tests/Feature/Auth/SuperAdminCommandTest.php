<?php

use App\Core\Audit\AuditLog;
use App\Models\User;
use App\Modules\Admin\Http\Middleware\EnsurePlatformAdmin;

it('creates the first Super Admin with a hidden password prompt', function () {
    $this->artisan('sportified:make-super-admin', ['email' => 'Root@Example.com', '--name' => 'Root'])
        ->expectsQuestion('Password for the new account (input hidden)', 'long-enough-pass-1')
        ->expectsOutputToContain('Created Super Admin root@example.com')->assertSuccessful();

    $user = User::where('email', 'root@example.com')->firstOrFail();
    expect($user->isPlatformAdmin())->toBeTrue()->and($user->hasVerifiedEmail())->toBeTrue();
    expect(AuditLog::where('action', 'platform.super_admin_granted')->count())->toBe(1);
});

it('promotes an existing account without touching its password', function () {
    $user = User::factory()->create(['email' => 'ada@example.com']);
    $hash = $user->password;

    $this->artisan('sportified:make-super-admin', ['email' => 'ada@example.com'])->assertSuccessful();

    expect($user->fresh()->isPlatformAdmin())->toBeTrue()->and($user->fresh()->password)->toBe($hash);
});

it('refuses a weak password for a new account', function () {
    $this->artisan('sportified:make-super-admin', ['email' => 'root@example.com'])
        ->expectsQuestion('Password for the new account (input hidden)', 'weak')->assertFailed();

    expect(User::where('email', 'root@example.com')->exists())->toBeFalse();
});

it('offers no way to claim or grant a platform role except an authenticated Super Admin route', function () {
    $routes = collect(app('router')->getRoutes()->getRoutes());

    $claim = $routes->filter(fn ($r) => str_contains(strtolower($r->uri()), 'claim'))->map->uri()->values()->all();
    $grants = $routes->filter(fn ($r) => str_contains($r->uri(), 'platform-role'));
    expect($claim)->toBe([])
        ->and($grants->count())->toBe(1)
        ->and($grants->first()->gatherMiddleware())->toContain('auth:sanctum')->toContain(EnsurePlatformAdmin::class);
});
