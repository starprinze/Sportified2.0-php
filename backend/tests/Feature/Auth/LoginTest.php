<?php

use App\Models\User;

beforeEach(fn () => $this->user = User::factory()->create(['email' => 'ada@example.com']));

it('logs in with the right credentials and records the login time', function () {
    $this->spa()->postJson('/api/v1/auth/login', ['email' => 'ADA@example.com', 'password' => 'password'])
        ->assertOk()->assertJsonPath('data.id', $this->user->id);

    expect($this->user->fresh()->last_login_at)->not->toBeNull();
    $this->spa()->getJson('/api/v1/me')->assertOk()->assertJsonPath('data.email', 'ada@example.com');
});

it('gives one identical answer for a wrong password, an unknown email and a disabled account', function () {
    $disabled = User::factory()->create(['email' => 'off@example.com']);
    $disabled->disabled_at = now();
    $disabled->save();

    $answers = collect([
        ['ada@example.com', 'wrong-password'],
        ['nobody@example.com', 'password'],
        ['off@example.com', 'password'],
    ])->map(fn ($c) => $this->spa()->postJson('/api/v1/auth/login', ['email' => $c[0], 'password' => $c[1]]));

    $answers->each(fn ($r) => $r->assertStatus(422)->assertJsonPath('code', 'validation_failed'));
    expect($answers->map(fn ($r) => $r->json('errors.email.0'))->unique()->count())->toBe(1);
    $this->spa()->getJson('/api/v1/me')->assertUnauthorized();
});

it('throttles repeated attempts on one account (429, standard error shape)', function () {
    foreach (range(1, 5) as $i) {
        $this->spa()->postJson('/api/v1/auth/login', ['email' => 'ada@example.com', 'password' => 'bad'])->assertStatus(422);
    }
    $this->spa()->postJson('/api/v1/auth/login', ['email' => 'ada@example.com', 'password' => 'password'])
        ->assertStatus(429)->assertJsonPath('code', 'too_many_requests');
});

it('throttles one IP that sprays many different accounts', function () {
    foreach (range(1, 30) as $i) {
        $this->spa()->postJson('/api/v1/auth/login', ['email' => "u{$i}@example.com", 'password' => 'bad'])->assertStatus(422);
    }
    $this->spa()->postJson('/api/v1/auth/login', ['email' => 'u99@example.com', 'password' => 'bad'])->assertStatus(429);
});

it('logs out and ends the session', function () {
    $this->spa()->postJson('/api/v1/auth/login', ['email' => 'ada@example.com', 'password' => 'password'])->assertOk();
    $this->spa()->postJson('/api/v1/auth/logout')->assertNoContent();
    $this->spa()->getJson('/api/v1/me')->assertUnauthorized();
});

it('locks out an account disabled while it has a live session', function () {
    $this->spa()->postJson('/api/v1/auth/login', ['email' => 'ada@example.com', 'password' => 'password'])->assertOk();
    $this->user->disabled_at = now();
    $this->user->save();

    $this->spa()->getJson('/api/v1/me')->assertUnauthorized();
});

it('requires authentication for every account endpoint', function () {
    $this->getJson('/api/v1/me')->assertUnauthorized();
    $this->patchJson('/api/v1/me/profile', ['name' => 'x'])->assertUnauthorized();
    $this->putJson('/api/v1/me/password', [])->assertUnauthorized();
    $this->postJson('/api/v1/auth/logout')->assertUnauthorized();
    $this->postJson('/api/v1/auth/email/resend')->assertUnauthorized();
});

it('ends a live session when the password changes elsewhere (reset or change on another device)', function () {
    $this->spa()->postJson('/api/v1/auth/login', ['email' => 'ada@example.com', 'password' => 'password'])->assertOk();
    $this->spa()->getJson('/api/v1/me')->assertOk();

    $this->user->password = 'changed-elsewhere-1';
    $this->user->save();

    $this->spa()->getJson('/api/v1/me')->assertUnauthorized();
});
