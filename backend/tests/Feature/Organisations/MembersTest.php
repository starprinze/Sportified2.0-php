<?php

use App\Core\Audit\AuditLog;
use App\Models\User;
use App\Modules\Organisations\Models\Membership;
use App\Modules\Permissions\OrganisationRoles;
use Laravel\Sanctum\Sanctum;

beforeEach(function () {
    $this->org = $this->makeOrganisation();
    $this->owner = $this->memberOf($this->org, 'active', 'owner');
    $this->organiser = $this->memberOf($this->org, 'active', 'organiser');
    $this->staff = $this->memberOf($this->org, 'active', 'staff');
    $this->url = "/api/v1/organisations/{$this->org->id}/members";
    $this->membershipOf = fn (User $u) => Membership::where('organisation_id', $this->org->id)->where('user_id', $u->id)->value('id');
});

it('lists members with their roles', function () {
    Sanctum::actingAs($this->organiser, ['*']);

    $res = $this->getJson($this->url)->assertOk();
    $roles = collect($res->json('data'))->pluck('role', 'user.email');
    expect($roles[$this->owner->email])->toBe('owner')->and($roles[$this->staff->email])->toBe('staff')->and($roles)->toHaveCount(3);
});

it('adds an existing account by email with a role, and audits it', function () {
    $newcomer = User::factory()->create();
    Sanctum::actingAs($this->organiser, ['*']);

    $this->postJson($this->url, ['email' => strtoupper($newcomer->email), 'role' => 'referee'])->assertCreated()->assertJsonPath('data.role', 'referee');

    expect(app(OrganisationRoles::class)->roleOf($newcomer, $this->org->id))->toBe('referee')
        ->and(AuditLog::where('action', 'membership.added')->where('organisation_id', $this->org->id)->count())->toBe(1);
});

it('refuses unknown accounts, duplicates and unknown roles', function () {
    Sanctum::actingAs($this->organiser, ['*']);

    $this->postJson($this->url, ['email' => 'ghost@example.com', 'role' => 'staff'])->assertStatus(422)->assertJsonStructure(['errors' => ['email']]);
    $this->postJson($this->url, ['email' => $this->staff->email, 'role' => 'staff'])->assertStatus(422)->assertJsonPath('code', 'already_member');
    $this->postJson($this->url, ['email' => User::factory()->create()->email, 'role' => 'god'])->assertStatus(422);
});

it('changes a member\'s role', function () {
    Sanctum::actingAs($this->organiser, ['*']);

    $this->patchJson("{$this->url}/".($this->membershipOf)($this->staff), ['role' => 'media'])->assertOk()->assertJsonPath('data.role', 'media');

    expect(app(OrganisationRoles::class)->roleOf($this->staff, $this->org->id))->toBe('media');
});

it('lets only an owner touch the owner role', function () {
    Sanctum::actingAs($this->organiser, ['*']);

    // organiser cannot make someone an owner, change an owner, or remove an owner
    $this->patchJson("{$this->url}/".($this->membershipOf)($this->staff), ['role' => 'owner'])->assertForbidden()->assertJsonPath('code', 'owner_only');
    $this->patchJson("{$this->url}/".($this->membershipOf)($this->owner), ['role' => 'viewer'])->assertStatus(403);
    $this->deleteJson("{$this->url}/".($this->membershipOf)($this->owner))->assertStatus(403);
    $this->postJson($this->url, ['email' => User::factory()->create()->email, 'role' => 'owner'])->assertStatus(403);

    Sanctum::actingAs($this->owner, ['*']);
    $this->patchJson("{$this->url}/".($this->membershipOf)($this->staff), ['role' => 'owner'])->assertOk();
});

it('always keeps at least one owner', function () {
    Sanctum::actingAs($this->owner, ['*']);
    $mine = ($this->membershipOf)($this->owner);

    $this->patchJson("{$this->url}/{$mine}", ['role' => 'viewer'])->assertStatus(422)->assertJsonPath('code', 'last_owner');
    $this->deleteJson("{$this->url}/{$mine}")->assertStatus(422)->assertJsonPath('code', 'last_owner');
    expect(app(OrganisationRoles::class)->ownerCount($this->org->id))->toBe(1);
});

it('removes a member and their role', function () {
    Sanctum::actingAs($this->organiser, ['*']);
    $id = ($this->membershipOf)($this->staff);

    $this->deleteJson("{$this->url}/{$id}")->assertNoContent();

    expect(Membership::find($id))->toBeNull()
        ->and(app(OrganisationRoles::class)->roleOf($this->staff, $this->org->id))->toBeNull();
    // and the removed user is now an outsider
    Sanctum::actingAs($this->staff, ['*']);
    $this->getJson("/api/v1/organisations/{$this->org->id}")->assertNotFound();
});

it('forbids staff and below from managing members', function () {
    Sanctum::actingAs($this->staff, ['*']);

    $this->postJson($this->url, ['email' => User::factory()->create()->email, 'role' => 'viewer'])->assertForbidden();
    $this->patchJson("{$this->url}/".($this->membershipOf)($this->organiser), ['role' => 'viewer'])->assertForbidden();
});

it('exposes the caller\'s memberships, roles and permissions at /me/access', function () {
    $other = $this->makeOrganisation();
    Sanctum::actingAs($this->staff, ['*']);

    $res = $this->getJson('/api/v1/me/access')->assertOk()->assertJsonPath('data.is_platform_admin', false);

    expect($res->json('data.memberships'))->toHaveCount(1)
        ->and($res->json('data.memberships.0.organisation.id'))->toBe($this->org->id)
        ->and($res->json('data.memberships.0.role'))->toBe('staff')
        ->and($res->json('data.memberships.0.permissions'))->toContain('events.manage')->not->toContain('members.manage');
});
