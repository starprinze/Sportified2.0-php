<?php

use App\Core\Audit\AuditLog;
use App\Models\User;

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

it('offers no HTTP route that grants a platform role', function () {
    $routes = collect(app('router')->getRoutes()->getRoutes())->map(fn ($r) => strtolower($r->uri()));

    expect($routes->filter(fn ($u) => str_contains($u, 'admin') || str_contains($u, 'claim'))->values()->all())->toBe([]);
});
