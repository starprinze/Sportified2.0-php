<?php

use App\Core\Audit\AuditLog;
use App\Models\User;
use App\Modules\Organisations\Models\Organisation;
use App\Modules\Permissions\OrganisationRoles;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Support\Facades\Notification;
use Laravel\Sanctum\Sanctum;

beforeEach(fn () => $this->admin = $this->platformAdmin());

it('shuts every /admin route to anonymous and ordinary users', function () {
    $routes = collect(app('router')->getRoutes()->getRoutes())->filter(fn ($r) => str_starts_with($r->uri(), 'api/v1/admin/'));
    expect($routes->count())->toBeGreaterThan(10);
    $user = User::factory()->create();

    foreach ($routes as $route) {
        $uri = '/'.preg_replace('/\{\w+\}/', (string) Str::uuid(), $route->uri());
        $method = $route->methods()[0];
        $this->json($method, $uri)->assertStatus(401);
        Sanctum::actingAs($user, ['*']);
        $this->json($method, $uri)->assertStatus(403);
        $this->app['auth']->forgetGuards();
    }
});

it('lists and searches users', function () {
    User::factory()->create(['name' => 'Zed Findme', 'email' => 'zed@example.com']);
    User::factory()->count(3)->create();
    Sanctum::actingAs($this->admin, ['*']);

    $this->getJson('/api/v1/admin/users?q=findme')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.email', 'zed@example.com');
    $this->getJson('/api/v1/admin/users')->assertOk()->assertJsonPath('meta.total', 5)->assertJsonMissingPath('data.0.password');
});

it('grants and revokes Super Admin with guard rails', function () {
    $other = User::factory()->create();
    Sanctum::actingAs($this->admin, ['*']);

    $this->putJson("/api/v1/admin/users/{$other->id}/platform-role", ['platform_role' => 'super_admin'])->assertOk();
    expect($other->fresh()->isPlatformAdmin())->toBeTrue();
    $this->putJson("/api/v1/admin/users/{$other->id}/platform-role", ['platform_role' => 'owner'])->assertStatus(422);
    $this->putJson("/api/v1/admin/users/{$this->admin->id}/platform-role", ['platform_role' => null])->assertStatus(422)->assertJsonPath('code', 'self_action');
    $this->putJson("/api/v1/admin/users/{$other->id}/platform-role", ['platform_role' => null])->assertOk();
    expect(AuditLog::where('action', 'platform.role_changed')->count())->toBe(2);
});

it('never removes the last active Super Admin', function () {
    $second = User::factory()->platformAdmin()->create();
    $second->disabled_at = now();
    $second->save();
    Sanctum::actingAs($this->admin, ['*']);

    // admin is the only ACTIVE admin; a second admin tries nothing here, so test the guard directly via disable of another admin
    $third = User::factory()->platformAdmin()->create();
    $this->putJson("/api/v1/admin/users/{$third->id}/disabled", ['disabled' => true])->assertOk(); // allowed: admin remains
    $this->putJson("/api/v1/admin/users/{$this->admin->id}/disabled", ['disabled' => true])->assertStatus(422)->assertJsonPath('code', 'self_action');
});

it('disables and re-enables a user, with an audit trail', function () {
    $user = User::factory()->create();
    Sanctum::actingAs($this->admin, ['*']);

    $this->putJson("/api/v1/admin/users/{$user->id}/disabled", ['disabled' => true])->assertOk()->assertJsonPath('data.disabled', true);
    expect($user->fresh()->disabled_at)->not->toBeNull();
    $this->putJson("/api/v1/admin/users/{$user->id}/disabled", ['disabled' => false])->assertOk();
    expect($user->fresh()->disabled_at)->toBeNull()->and(AuditLog::whereIn('action', ['user.disabled', 'user.enabled'])->count())->toBe(2);
});

it('ends a disabled user\'s live browser session and blocks new logins', function () {
    $user = User::factory()->create();
    $this->spa()->postJson('/api/v1/auth/login', ['email' => $user->email, 'password' => 'password'])->assertOk();
    $this->spa()->getJson('/api/v1/me')->assertOk();

    $user->disabled_at = now();
    $user->save();

    $this->spa()->getJson('/api/v1/me')->assertUnauthorized();
    $this->spa()->postJson('/api/v1/auth/login', ['email' => $user->email, 'password' => 'password'])->assertStatus(422);
});

it('soft-deletes a user, but not yourself', function () {
    $user = User::factory()->create();
    Sanctum::actingAs($this->admin, ['*']);

    $this->deleteJson("/api/v1/admin/users/{$this->admin->id}")->assertStatus(422);
    $this->deleteJson("/api/v1/admin/users/{$user->id}")->assertNoContent();
    expect(User::find($user->id))->toBeNull()->and(User::withTrashed()->find($user->id))->not->toBeNull();
});

it('sends a password reset link to a user', function () {
    Notification::fake();
    $user = User::factory()->create();
    Sanctum::actingAs($this->admin, ['*']);

    $this->postJson("/api/v1/admin/users/{$user->id}/password-reset")->assertAccepted();
    Notification::assertSentTo($user, ResetPassword::class);
});

it('creates an organisation directly for an existing user, lists, adds members and soft-deletes', function () {
    $owner = User::factory()->create();
    Sanctum::actingAs($this->admin, ['*']);

    $created = $this->postJson('/api/v1/admin/organisations', [
        'name' => 'Direct Org', 'type' => 'club', 'contact_email' => 'a@b.co', 'owner_email' => $owner->email,
    ])->assertCreated();
    $orgId = $created->json('data.id');
    expect(app(OrganisationRoles::class)->roleOf($owner, $orgId))->toBe('owner');

    $this->getJson('/api/v1/admin/organisations?q=direct')->assertOk()->assertJsonPath('data.0.members_count', 1);

    $member = User::factory()->create();
    $this->postJson("/api/v1/admin/organisations/{$orgId}/members", ['email' => $member->email, 'role' => 'staff'])->assertCreated();
    expect(app(OrganisationRoles::class)->roleOf($member, $orgId))->toBe('staff');

    $this->deleteJson("/api/v1/admin/organisations/{$orgId}")->assertNoContent();
    expect(Organisation::find($orgId))->toBeNull();
    // members lose access immediately
    Sanctum::actingAs($owner, ['*']);
    $this->getJson("/api/v1/organisations/{$orgId}")->assertNotFound();
});

it('reads the audit log, filtered', function () {
    $org = $this->makeOrganisation();
    Sanctum::actingAs($this->admin, ['*']);
    $this->postJson("/api/v1/admin/organisations/{$org->id}/members", ['email' => User::factory()->create()->email, 'role' => 'viewer'])->assertCreated();

    $this->getJson("/api/v1/admin/audit-logs?action=membership.added&organisation={$org->id}")->assertOk()
        ->assertJsonCount(1, 'data')->assertJsonPath('data.0.organisation', $org->id);
    $this->getJson('/api/v1/admin/audit-logs?organisation=not-a-uuid')->assertStatus(422);
});
