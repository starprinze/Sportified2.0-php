<?php

use App\Models\User;
use App\Modules\Organisations\Models\Membership;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\Schema;
use Spatie\Permission\PermissionRegistrar;

/**
 * The Stage 3 spike (carried over from Stage 1): with `teams = true`, role DEFINITIONS are shared (organisation_id NULL)
 * while ASSIGNMENTS are per organisation, so one user can be organiser in A and viewer in B.
 */
function team(?string $id): void
{
    app(PermissionRegistrar::class)->setPermissionsTeamId($id);
    app(PermissionRegistrar::class)->forgetCachedPermissions();
}

beforeEach(function () {
    $this->a = $this->makeOrganisation();
    $this->b = $this->makeOrganisation();
    $this->user = User::factory()->create();
    foreach ([$this->a, $this->b] as $org) {
        (new Membership)->forceFill(['organisation_id' => $org->id, 'user_id' => $this->user->id, 'status' => 'active'])->save();
    }
    team(null);
    // organiser / viewer and their permissions come from the seed migration (RoleMatrix), shared by all organisations
});

it('lets one shared role definition carry a different assignment in each organisation', function () {
    team($this->a->id);
    $this->user->assignRole('organiser');
    team($this->b->id);
    $this->user->assignRole('viewer');

    team($this->a->id);
    $this->user->unsetRelation('roles')->unsetRelation('permissions');
    expect($this->user->hasRole('organiser'))->toBeTrue()->and($this->user->hasRole('viewer'))->toBeFalse()->and($this->user->can('events.manage'))->toBeTrue();

    team($this->b->id);
    $this->user->unsetRelation('roles')->unsetRelation('permissions');
    expect($this->user->hasRole('viewer'))->toBeTrue()->and($this->user->hasRole('organiser'))->toBeFalse()->and($this->user->can('events.manage'))->toBeFalse();
});

it('has no role at all outside an organisation where none was assigned', function () {
    team($this->a->id);
    $this->user->assignRole('organiser');
    $other = $this->makeOrganisation();
    team($other->id);
    $this->user->unsetRelation('roles')->unsetRelation('permissions');

    expect($this->user->getRoleNames()->all())->toBe([]);
});

it('refuses, in the database, a role for someone who is not a member', function () {
    $stranger = User::factory()->create();
    team($this->a->id);

    expect(fn () => $stranger->assignRole('organiser'))->toThrow(QueryException::class);
});

it('removes the role assignment when the membership is deleted', function () {
    team($this->a->id);
    $this->user->assignRole('organiser');
    Membership::where('organisation_id', $this->a->id)->where('user_id', $this->user->id)->delete();

    expect(Schema::hasTable('model_has_roles'))->toBeTrue();
    expect(app('db')->table('model_has_roles')->count())->toBe(0);
});
