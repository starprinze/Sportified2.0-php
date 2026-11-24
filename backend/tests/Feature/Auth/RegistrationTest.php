<?php

use App\Models\User;
use Illuminate\Auth\Notifications\VerifyEmail;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\URL;

const GOOD_PASSWORD = 'correct-horse-9';

it('registers a user, signs them in and sends a verification email', function () {
    Notification::fake();

    $res = $this->spa()->postJson('/api/v1/auth/register', ['email' => 'New@Example.com', 'password' => GOOD_PASSWORD]);

    $res->assertCreated()->assertJsonPath('data.email', 'new@example.com')->assertJsonPath('data.email_verified', false)
        ->assertJsonPath('data.platform_role', null);
    $user = User::where('email', 'new@example.com')->firstOrFail();
    expect($user->name)->toBe('new');
    Notification::assertSentTo($user, VerifyEmail::class);
    $this->spa()->getJson('/api/v1/me')->assertOk()->assertJsonPath('data.id', $user->id);
});

it('never lets a client set platform_role or disabled_at at registration', function () {
    $this->spa()->postJson('/api/v1/auth/register', [
        'email' => 'mallory@example.com', 'password' => GOOD_PASSWORD,
        'platform_role' => 'super_admin', 'disabled_at' => null, 'email_verified_at' => now()->toDateTimeString(),
    ])->assertCreated()->assertJsonPath('data.platform_role', null)->assertJsonPath('data.is_platform_admin', false);

    expect(User::where('email', 'mallory@example.com')->first()->email_verified_at)->toBeNull();
});

it('rejects weak passwords and duplicate emails with the standard error shape', function () {
    User::factory()->create(['email' => 'taken@example.com']);

    $this->spa()->postJson('/api/v1/auth/register', ['email' => 'a@example.com', 'password' => 'short1'])
        ->assertStatus(422)->assertJsonPath('code', 'validation_failed')->assertJsonStructure(['errors' => ['password']]);
    $this->spa()->postJson('/api/v1/auth/register', ['email' => 'TAKEN@example.com', 'password' => GOOD_PASSWORD])
        ->assertStatus(422)->assertJsonStructure(['errors' => ['email']]);
});

it('refuses requests that did not come from the registered frontend (no session)', function () {
    $this->postJson('/api/v1/auth/register', ['email' => 'a@example.com', 'password' => GOOD_PASSWORD])->assertStatus(400);
});

it('verifies an email through the signed link and redirects to the app', function () {
    $user = User::factory()->unverified()->create();
    $url = URL::temporarySignedRoute('verification.verify', now()->addHour(), ['id' => $user->id, 'hash' => sha1($user->email)]);

    $this->get($url)->assertRedirect('http://localhost:8080/login?verified=1');
    expect($user->fresh()->hasVerifiedEmail())->toBeTrue();
});

it('rejects a verification link with a bad signature or the wrong hash', function () {
    $user = User::factory()->unverified()->create();

    $this->get("/api/v1/auth/email/verify/{$user->id}/".sha1($user->email))->assertStatus(403);
    $wrong = URL::temporarySignedRoute('verification.verify', now()->addHour(), ['id' => $user->id, 'hash' => sha1('other@example.com')]);
    $this->get($wrong)->assertStatus(403);
    expect($user->fresh()->hasVerifiedEmail())->toBeFalse();
});

it('resends the verification email only to unverified users', function () {
    Notification::fake();
    $unverified = User::factory()->unverified()->create();
    $verified = User::factory()->create();

    $this->actingAs($unverified, 'sanctum')->postJson('/api/v1/auth/email/resend')->assertAccepted();
    Notification::assertSentTo($unverified, VerifyEmail::class);

    $this->actingAs($verified, 'sanctum')->postJson('/api/v1/auth/email/resend')->assertAccepted();
    Notification::assertNotSentTo($verified, VerifyEmail::class);
});
