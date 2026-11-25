<?php

use App\Core\Audit\AuditLog;
use App\Models\User;
use App\Modules\Organisations\Actions\CreateOrganisation;
use App\Modules\Organisations\Models\Organisation;
use App\Modules\Organisations\Notifications\ApplicationDecided;
use App\Modules\Permissions\OrganisationRoles;
use Illuminate\Support\Facades\Notification;
use Illuminate\Testing\TestResponse;
use Laravel\Sanctum\Sanctum;

const APP = ['name' => 'Lagos Youth League', 'type' => 'league', 'country' => 'NG', 'contact_email' => 'hello@lyl.test', 'sports' => ['football']];

beforeEach(function () {
    Notification::fake();
    $this->applicant = User::factory()->create(); // factory users are verified
    $this->admin = $this->platformAdmin();
});

function submitApplication($test, array $over = []): TestResponse
{
    return $test->postJson('/api/v1/organisation-applications', array_merge(APP, $over));
}

it('accepts an application from a verified user and audits it', function () {
    Sanctum::actingAs($this->applicant, ['*']);

    submitApplication($this)->assertCreated()->assertJsonPath('data.status', 'submitted');

    expect(AuditLog::where('action', 'application.submitted')->count())->toBe(1);
    $this->getJson('/api/v1/organisation-applications/mine')->assertOk()->assertJsonCount(1, 'data');
});

it('rejects: unverified email, a second open application, duplicate names, closed onboarding', function () {
    Sanctum::actingAs(User::factory()->unverified()->create(), ['*']);
    submitApplication($this)->assertForbidden()->assertJsonPath('code', 'email_unverified');

    Sanctum::actingAs($this->applicant, ['*']);
    submitApplication($this)->assertCreated();
    submitApplication($this, ['name' => 'Another'])->assertStatus(422)->assertJsonPath('code', 'application_open');

    Sanctum::actingAs(User::factory()->create(), ['*']);
    submitApplication($this, ['name' => 'lagos youth league'])->assertStatus(422)->assertJsonStructure(['errors' => ['name']]);

    config(['sportified.onboarding_mode' => 'closed']);
    submitApplication($this, ['name' => 'Fresh Name'])->assertForbidden()->assertJsonPath('code', 'onboarding_closed');
});

it('cannot set its own status or reviewer through the form', function () {
    Sanctum::actingAs($this->applicant, ['*']);

    submitApplication($this, ['status' => 'approved', 'reviewer_id' => $this->admin->id, 'organisation_id' => (string) Str::uuid()])
        ->assertCreated()->assertJsonPath('data.status', 'submitted');
    expect(Organisation::count())->toBe(0);
});

it('creates the organisation, owner membership and owner role when a Super Admin approves', function () {
    Sanctum::actingAs($this->applicant, ['*']);
    $id = submitApplication($this)->json('data.id');

    Sanctum::actingAs($this->admin, ['*']);
    $this->postJson("/api/v1/admin/applications/{$id}/approve", ['note' => 'Welcome'])->assertOk()->assertJsonPath('data.status', 'approved');

    $org = Organisation::where('name', 'Lagos Youth League')->firstOrFail();
    expect($org->slug)->toBe('lagos-youth-league')->and($org->owner_id)->toBe($this->applicant->id)->and($org->status)->toBe('active')
        ->and(app(OrganisationRoles::class)->roleOf($this->applicant, $org->id))->toBe('owner')
        ->and(AuditLog::where('action', 'organisation.created')->count())->toBe(1)
        ->and(AuditLog::where('action', 'application.approved')->count())->toBe(1);
    Notification::assertSentTo($this->applicant, ApplicationDecided::class);

    // and the new owner can now manage it
    Sanctum::actingAs($this->applicant, ['*']);
    $this->getJson("/api/v1/organisations/{$org->id}/members")->assertOk();
    $this->postJson("/api/v1/admin/applications/{$id}/approve")->assertForbidden();
});

it('cannot approve the same application twice', function () {
    Sanctum::actingAs($this->applicant, ['*']);
    $id = submitApplication($this)->json('data.id');
    Sanctum::actingAs($this->admin, ['*']);

    $this->postJson("/api/v1/admin/applications/{$id}/approve")->assertOk();
    $this->postJson("/api/v1/admin/applications/{$id}/approve")->assertStatus(422)->assertJsonPath('code', 'application_closed');
    expect(Organisation::count())->toBe(1);
});

it('rejects and asks for information, which needs a note, and lets the applicant answer', function () {
    Sanctum::actingAs($this->applicant, ['*']);
    $id = submitApplication($this)->json('data.id');

    Sanctum::actingAs($this->admin, ['*']);
    $this->postJson("/api/v1/admin/applications/{$id}/request-info", [])->assertStatus(422);
    $this->postJson("/api/v1/admin/applications/{$id}/request-info", ['note' => 'Which league?'])->assertOk()->assertJsonPath('data.status', 'needs_info');

    Sanctum::actingAs($this->applicant, ['*']);
    $this->putJson("/api/v1/organisation-applications/{$id}", array_merge(APP, ['description' => 'Under-16 league']))->assertOk()->assertJsonPath('data.status', 'submitted');

    Sanctum::actingAs($this->admin, ['*']);
    $this->postJson("/api/v1/admin/applications/{$id}/reject", [])->assertStatus(422);
    $this->postJson("/api/v1/admin/applications/{$id}/reject", ['note' => 'Not eligible'])->assertOk()->assertJsonPath('data.status', 'rejected');
    expect(Organisation::count())->toBe(0);
    Notification::assertSentToTimes($this->applicant, ApplicationDecided::class, 2);
});

it('lets the applicant withdraw, and nobody else touch their application', function () {
    Sanctum::actingAs($this->applicant, ['*']);
    $id = submitApplication($this)->json('data.id');

    Sanctum::actingAs(User::factory()->create(), ['*']);
    $this->postJson("/api/v1/organisation-applications/{$id}/withdraw")->assertNotFound();
    $this->putJson("/api/v1/organisation-applications/{$id}", APP)->assertNotFound();

    Sanctum::actingAs($this->applicant, ['*']);
    $this->postJson("/api/v1/organisation-applications/{$id}/withdraw")->assertOk()->assertJsonPath('data.status', 'withdrawn');
    submitApplication($this, ['name' => 'Second Try'])->assertCreated(); // a new one is allowed once the first is closed
});

it('approves automatically when onboarding_mode is auto', function () {
    config(['sportified.onboarding_mode' => 'auto']);
    Sanctum::actingAs($this->applicant, ['*']);

    submitApplication($this)->assertCreated()->assertJsonPath('data.status', 'approved');
    expect(Organisation::where('owner_id', $this->applicant->id)->count())->toBe(1);
});

it('keeps the review queue away from ordinary users and anonymous callers', function () {
    $this->getJson('/api/v1/admin/applications')->assertUnauthorized();
    Sanctum::actingAs($this->applicant, ['*']);
    $this->getJson('/api/v1/admin/applications')->assertForbidden();
    $this->postJson('/api/v1/admin/applications/x/approve')->assertForbidden();
});

it('gives every organisation a unique, non-reserved slug', function () {
    $create = app(CreateOrganisation::class);
    $slugs = collect(['Admin', 'Same Name', 'Same Name!'])->map(fn ($n) => $create->handle(['name' => $n], User::factory()->create())->slug);

    expect($slugs->all())->toBe(['admin-org', 'same-name', 'same-name-2']);
});
