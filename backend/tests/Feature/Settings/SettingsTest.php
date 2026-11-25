<?php

use App\Core\Audit\AuditLog;
use App\Modules\Settings\PlatformSetting;
use Laravel\Sanctum\Sanctum;

it('lets a Super Admin save public settings, audited, and anyone read them', function () {
    Sanctum::actingAs($this->platformAdmin(), ['*']);
    $this->putJson('/api/v1/admin/settings', ['values' => ['cloudinary.cloud_name' => 'demo', 'site.tagline' => null]])->assertOk();
    $this->app['auth']->forgetGuards();

    $data = $this->getJson('/api/v1/settings/public?keys[]=cloudinary.cloud_name&keys[]=site.tagline&keys[]=missing')->assertOk()->json('data');
    expect($data)->toBe(['cloudinary.cloud_name' => 'demo', 'site.tagline' => null, 'missing' => null]);
    expect(AuditLog::where('action', 'settings.updated')->count())->toBe(1);
});

it('never returns a non-public row and refuses secret-looking names', function () {
    $s = new PlatformSetting;
    $s->key = 'internal.flag';
    $s->value = 'x';
    $s->is_public = false;
    $s->save();

    expect($this->getJson('/api/v1/settings/public?keys[]=internal.flag')->assertOk()->json('data'))->toBe(['internal.flag' => null]);
    Sanctum::actingAs($this->platformAdmin(), ['*']);
    $this->putJson('/api/v1/admin/settings', ['values' => ['cloudinary.api_secret' => 'nope']])->assertStatus(422);
    $this->putJson('/api/v1/admin/settings', ['values' => ['Bad Key!' => 'x']])->assertStatus(422);
    expect(PlatformSetting::find('cloudinary.api_secret'))->toBeNull();
});

it('keeps writing settings away from everyone but Super Admins', function () {
    $this->putJson('/api/v1/admin/settings', ['values' => ['a' => 'b']])->assertUnauthorized();
    Sanctum::actingAs($this->memberOf($this->makeOrganisation()), ['*']);
    $this->putJson('/api/v1/admin/settings', ['values' => ['a' => 'b']])->assertForbidden();
});
