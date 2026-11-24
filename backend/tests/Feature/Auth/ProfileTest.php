<?php

use App\Models\User;

it('shows the current user', function () {
    $user = User::factory()->create();

    $this->actingAs($user, 'sanctum')->getJson('/api/v1/me')->assertOk()
        ->assertJsonPath('data.id', $user->id)->assertJsonMissingPath('data.password');
});

it('updates name and username', function () {
    $user = User::factory()->create();

    $this->actingAs($user, 'sanctum')->patchJson('/api/v1/me/profile', ['name' => 'Ada L', 'username' => 'ada_l'])
        ->assertOk()->assertJsonPath('data.name', 'Ada L')->assertJsonPath('data.username', 'ada_l');
});

it('ignores attempts to change protected fields through the profile endpoint', function () {
    $user = User::factory()->create(['email' => 'ada@example.com']);

    $this->actingAs($user, 'sanctum')->patchJson('/api/v1/me/profile', [
        'name' => 'Ada', 'platform_role' => 'super_admin', 'email' => 'evil@example.com', 'email_verified_at' => null, 'disabled_at' => now(),
    ])->assertOk()->assertJsonPath('data.platform_role', null);

    $fresh = $user->fresh();
    expect($fresh->platform_role)->toBeNull()->and($fresh->email)->toBe('ada@example.com')->and($fresh->disabled_at)->toBeNull();
});

it('rejects a username that is taken by someone else but accepts your own', function () {
    User::factory()->create(['username' => 'taken']);
    $me = User::factory()->create(['username' => 'mine']);
    $this->actingAs($me, 'sanctum');

    $this->patchJson('/api/v1/me/profile', ['username' => 'taken'])->assertStatus(422)->assertJsonStructure(['errors' => ['username']]);
    $this->patchJson('/api/v1/me/profile', ['username' => 'mine'])->assertOk();
});
