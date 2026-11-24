<?php

use App\Models\User;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Password;

it('answers a reset request identically for known and unknown addresses, and only emails the known one', function () {
    Notification::fake();
    $user = User::factory()->create(['email' => 'ada@example.com']);

    $known = $this->spa()->postJson('/api/v1/auth/forgot-password', ['email' => 'ada@example.com']);
    $unknown = $this->spa()->postJson('/api/v1/auth/forgot-password', ['email' => 'ghost@example.com']);

    $known->assertAccepted();
    expect($unknown->status())->toBe(202)->and($unknown->json())->toBe($known->json());
    Notification::assertSentTo($user, ResetPassword::class, function ($n) use ($user) {
        $url = $n->toMail($user)->actionUrl;

        return str_starts_with($url, 'http://localhost:8080/reset-password?token=') && str_contains($url, 'email=ada%40example.com');
    });
    Notification::assertSentTimes(ResetPassword::class, 1);
});

it('resets the password with a valid token, once', function () {
    $user = User::factory()->create();
    $token = Password::createToken($user);

    $this->spa()->postJson('/api/v1/auth/reset-password', ['email' => $user->email, 'token' => $token, 'password' => 'brand-new-pass-7'])->assertOk();
    expect(Hash::check('brand-new-pass-7', $user->fresh()->password))->toBeTrue();

    $this->spa()->postJson('/api/v1/auth/reset-password', ['email' => $user->email, 'token' => $token, 'password' => 'another-pass-77'])
        ->assertStatus(422)->assertJsonStructure(['errors' => ['email']]);
});

it('rejects a wrong token and a weak new password', function () {
    $user = User::factory()->create();
    $token = Password::createToken($user);

    $this->spa()->postJson('/api/v1/auth/reset-password', ['email' => $user->email, 'token' => 'nope', 'password' => 'brand-new-pass-7'])->assertStatus(422);
    $this->spa()->postJson('/api/v1/auth/reset-password', ['email' => $user->email, 'token' => $token, 'password' => 'weak'])
        ->assertStatus(422)->assertJsonStructure(['errors' => ['password']]);
    expect(Hash::check('password', $user->fresh()->password))->toBeTrue();
});

it('changes the password only with the correct current password', function () {
    $user = User::factory()->create();
    $this->actingAs($user, 'sanctum');

    $this->putJson('/api/v1/me/password', ['current_password' => 'wrong', 'password' => 'brand-new-pass-7'])
        ->assertStatus(422)->assertJsonStructure(['errors' => ['current_password']]);
    $this->putJson('/api/v1/me/password', ['current_password' => 'password', 'password' => 'password'])->assertStatus(422);
    $this->putJson('/api/v1/me/password', ['current_password' => 'password', 'password' => 'brand-new-pass-7'])->assertNoContent();

    expect(Hash::check('brand-new-pass-7', $user->fresh()->password))->toBeTrue();
});
