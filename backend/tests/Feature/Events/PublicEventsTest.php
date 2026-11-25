<?php

use App\Modules\Events\Http\Resources\PublicEventResource;
use Database\Factories\EventFactory;
use Laravel\Sanctum\Sanctum;

const PUBLIC_NEW_EVENT = ['name' => 'Harmattan Cup', 'sport' => 'football', 'start_date' => '2027-01-10', 'end_date' => '2027-01-20'];

beforeEach(function () {
    $this->org = $this->makeOrganisation();
    $this->make = fn (array $state = []) => $this->tenant()->runAs($this->org->id, fn () => EventFactory::new()->inOrganisation($this->org->id)->create($state));
});

it('lists only published, non-archived events to anonymous visitors', function () {
    $public = ($this->make)(['visibility' => 'public', 'name' => 'Public Cup']);
    ($this->make)(['visibility' => 'draft']);
    ($this->make)(['visibility' => 'unlisted']);
    ($this->make)(['visibility' => 'public', 'status' => 'archived']);

    $res = $this->getJson('/api/v1/events')->assertOk();

    expect(collect($res->json('data'))->pluck('id')->all())->toBe([$public->id]);
});

it('serves drafts as 404, link-only events by id, and archived history by id', function () {
    $draft = ($this->make)(['visibility' => 'draft']);
    $unlisted = ($this->make)(['visibility' => 'unlisted']);
    $archived = ($this->make)(['visibility' => 'public', 'status' => 'archived']);

    $this->getJson("/api/v1/events/{$draft->id}")->assertNotFound();
    $this->getJson("/api/v1/events/{$unlisted->id}")->assertOk()->assertJsonPath('data.id', $unlisted->id);
    $this->getJson("/api/v1/events/{$archived->id}")->assertOk();
    $this->getJson('/api/v1/events/not-a-uuid')->assertNotFound();
});

it('exposes only the allow-listed public fields', function () {
    $event = ($this->make)(['visibility' => 'public']);

    $data = $this->getJson("/api/v1/events/{$event->id}")->assertOk()->json('data');

    expect(array_keys($data))->toEqualCanonicalizing(PublicEventResource::FIELDS)
        ->and($data)->not->toHaveKeys(['visibility', 'published_at', 'organisation_id', 'competition_id', 'season_id', 'created_at'])
        ->and(array_keys($data['organisation']))->toEqualCanonicalizing(['name', 'slug']);
});

it('filters the directory by sport and status and paginates', function () {
    ($this->make)(['visibility' => 'public', 'sport_key' => 'football', 'status' => 'ongoing']);
    ($this->make)(['visibility' => 'public', 'sport_key' => 'basketball', 'status' => 'upcoming']);
    ($this->make)(['visibility' => 'public', 'sport_key' => 'basketball', 'status' => 'upcoming']);

    $this->getJson('/api/v1/events?sport=basketball')->assertOk()->assertJsonCount(2, 'data');
    $this->getJson('/api/v1/events?status=ongoing')->assertOk()->assertJsonCount(1, 'data');
    $this->getJson('/api/v1/events?per_page=2')->assertOk()->assertJsonCount(2, 'data')->assertJsonPath('meta.total', 3);
});

it('mixes organisations in the public directory but never leaks their private data', function () {
    $other = $this->makeOrganisation();
    $this->tenant()->runAs($other->id, fn () => EventFactory::new()->inOrganisation($other->id)->create(['visibility' => 'public']));
    ($this->make)(['visibility' => 'public']);

    $res = $this->getJson('/api/v1/events')->assertOk();

    expect($res->json('data'))->toHaveCount(2);
    expect(json_encode($res->json()))->not->toContain($this->org->id)->not->toContain($other->id);
});

it('tells the UI whether the caller may manage an event (but the write endpoints still decide)', function () {
    $event = ($this->make)(['visibility' => 'public']);
    $manager = $this->memberOf($this->org, 'active', 'staff');
    $viewer = $this->memberOf($this->org, 'active', 'viewer');
    $outsider = $this->memberOf($this->makeOrganisation());

    $this->getJson("/api/v1/events/{$event->id}/abilities")->assertUnauthorized();
    foreach ([[$manager, true], [$viewer, false], [$outsider, false], [$this->platformAdmin(), true]] as [$user, $expected]) {
        Sanctum::actingAs($user, ['*']);
        $this->getJson("/api/v1/events/{$event->id}/abilities")->assertOk()->assertJsonPath('data.manage', $expected);
    }
    Sanctum::actingAs($manager, ['*']);
    $this->getJson('/api/v1/events/'.fake()->uuid().'/abilities')->assertOk()->assertJsonPath('data.manage', false);
});

it('lets a Super Admin list every event, create for any organisation and edit sports', function () {
    $draft = ($this->make)(['visibility' => 'draft']);
    $other = $this->makeOrganisation();
    Sanctum::actingAs($this->platformAdmin(), ['*']);

    $ids = collect($this->getJson('/api/v1/admin/events')->assertOk()->json('data'))->pluck('id');
    expect($ids)->toContain($draft->id);

    $this->postJson('/api/v1/admin/events', array_merge(PUBLIC_NEW_EVENT, ['organisation' => $other->id]))->assertCreated()->assertJsonPath('data.organisation.id', $other->id);
    $this->postJson('/api/v1/admin/events', PUBLIC_NEW_EVENT)->assertStatus(422);

    $sport = ['name' => 'Padel', 'icon' => '🎾', 'category' => 'team', 'allows_draw' => false, 'score_label' => 'Games', 'period_label' => 'Set', 'periods' => 3,
        'has_overtime' => false, 'has_penalties' => false, 'winner_by' => 'higher', 'standings_points' => ['win' => 2, 'draw' => 0, 'loss' => 0],
        'tie_breakers' => ['wins', 'diff'], 'event_types' => ['point', 'note']];
    $this->putJson('/api/v1/admin/sports/padel', $sport)->assertOk();
    $this->putJson('/api/v1/admin/sports/Bad-Key', $sport)->assertNotFound();
    $this->putJson('/api/v1/admin/sports/padel', array_merge($sport, ['standings_points' => ['win' => 99, 'draw' => 0, 'loss' => 0]]))->assertStatus(422);
    expect(collect($this->getJson('/api/v1/sports')->json('data'))->pluck('id'))->toContain('padel');
});

it('keeps the admin event and sport endpoints away from everyone else', function () {
    Sanctum::actingAs($this->memberOf($this->org), ['*']);

    $this->getJson('/api/v1/admin/events')->assertForbidden();
    $this->putJson('/api/v1/admin/sports/padel', [])->assertForbidden();
});
