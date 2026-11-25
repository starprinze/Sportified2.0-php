<?php

use App\Core\Audit\AuditLog;
use App\Modules\Organisations\Models\Membership;
use App\Modules\Permissions\OrganisationRoles;
use App\Modules\Permissions\RoleMatrix;
use Laravel\Sanctum\Sanctum;

/** Independent restatement of the approved role table (plan section 4). Roles as rows, abilities as columns. */
const EXPECTED = [
    //            settings delete members events teams fixtures score  commentary media  notify analytics
    'owner' => [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    'organiser' => [1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    'staff' => [0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1],
    'referee' => [0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0],
    'media' => [0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0],
    'volunteer' => [0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
    'viewer' => [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
];
const ABILITIES = ['org.settings', 'org.delete', 'members.manage', 'events.manage', 'teams.manage', 'fixtures.manage',
    'matches.score', 'commentary.manage', 'media.manage', 'notifications.publish', 'analytics.view'];

it('grants exactly the approved permissions to each role', function (string $role) {
    $org = $this->makeOrganisation();
    $user = $this->memberOf($org, 'active', $role);

    app(OrganisationRoles::class)->in($org->id, function () use ($user, $role) {
        $user->unsetRelation('roles');
        foreach (ABILITIES as $i => $ability) {
            expect($user->can($ability))->toBe((bool) EXPECTED[$role][$i], "{$role} / {$ability}");
        }
    });
})->with(RoleMatrix::ROLES);

it('keeps the code matrix and the approved table in step', function () {
    expect(array_keys(EXPECTED))->toBe(RoleMatrix::ROLES);
    foreach (EXPECTED as $role => $flags) {
        $granted = array_values(array_filter(ABILITIES, fn ($a, $i) => $flags[$i], ARRAY_FILTER_USE_BOTH));
        expect(RoleMatrix::matrix()[$role])->toEqualCanonicalizing($granted);
    }
});

it('enforces the role on the HTTP endpoints (settings and member management)', function (string $role, int $settings, int $members) {
    $org = $this->makeOrganisation();
    Sanctum::actingAs($this->memberOf($org, 'active', $role), ['*']);

    $this->patchJson("/api/v1/organisations/{$org->id}", ['description' => 'x'])->assertStatus($settings);
    $this->getJson("/api/v1/organisations/{$org->id}/members")->assertStatus($members);
    $this->getJson("/api/v1/organisations/{$org->id}")->assertOk(); // every member can see their organisation
})->with([
    ['owner', 200, 200], ['organiser', 200, 200], ['staff', 403, 403], ['referee', 403, 403],
    ['media', 403, 403], ['volunteer', 403, 403], ['viewer', 403, 403],
]);

it('gives a user different roles in different organisations', function () {
    $a = $this->makeOrganisation();
    $b = $this->makeOrganisation();
    $user = $this->memberOf($a, 'active', 'organiser');
    (new Membership)->forceFill(['organisation_id' => $b->id, 'user_id' => $user->id, 'status' => 'active'])->save();
    app(OrganisationRoles::class)->assign($user, $b->id, 'viewer');
    Sanctum::actingAs($user, ['*']);

    $this->patchJson("/api/v1/organisations/{$a->id}", ['description' => 'x'])->assertOk();
    $this->patchJson("/api/v1/organisations/{$b->id}", ['description' => 'x'])->assertForbidden();
});

it('lets a platform admin act inside an organisation only through the audited path', function () {
    $org = $this->makeOrganisation();
    Sanctum::actingAs($this->platformAdmin(), ['*']);

    $this->patchJson("/api/v1/organisations/{$org->id}", ['description' => 'by admin'])->assertOk();
    expect(AuditLog::where('action', 'platform_access')->where('platform_access', true)->count())->toBe(1);
});

it('does not let a client choose the status, owner or slug of an organisation', function () {
    $org = $this->makeOrganisation();
    $owner = $this->memberOf($org);
    Sanctum::actingAs($owner, ['*']);

    $this->patchJson("/api/v1/organisations/{$org->id}", ['name' => 'Ok Name', 'status' => 'suspended', 'owner_id' => $owner->id, 'slug' => 'hijack', 'plan_key' => 'pro'])->assertOk();

    $fresh = $org->fresh();
    expect($fresh->name)->toBe('Ok Name')->and($fresh->status)->toBe('active')->and($fresh->slug)->not->toBe('hijack')->and($fresh->plan_key)->toBe('free');
});
