<?php

use App\Core\Audit\AuditLog;
use App\Modules\Events\Models\Event;
use App\Modules\Events\Models\Season;
use Database\Factories\EventFactory;
use Illuminate\Database\QueryException;
use Laravel\Sanctum\Sanctum;

const NEW_EVENT = ['name' => 'Harmattan Cup', 'sport' => 'football', 'start_date' => '2027-01-10', 'end_date' => '2027-01-20'];

beforeEach(function () {
    $this->org = $this->makeOrganisation();
    $this->other = $this->makeOrganisation();
    $this->organiser = $this->memberOf($this->org, 'active', 'organiser');
    $this->url = "/api/v1/organisations/{$this->org->id}";
    $this->makeEvent = fn ($org = null, array $state = []) => $this->tenant()->runAs(($org ?? $this->org)->id, fn () => EventFactory::new()->inOrganisation(($org ?? $this->org)->id)->create($state));
});

it('seeds the multi-sport registry and exposes it publicly', function () {
    $res = $this->getJson('/api/v1/sports')->assertOk();
    $keys = collect($res->json('data'))->pluck('id');

    expect($keys)->toContain('football', 'basketball', 'volleyball')->and($keys->count())->toBeGreaterThanOrEqual(8);
    $football = collect($res->json('data'))->firstWhere('id', 'football');
    expect($football['allowsDraw'] ?? $football['allows_draw'])->toBeTrue();
});

it('creates an event as a draft with a unique slug, audited', function () {
    Sanctum::actingAs($this->organiser, ['*']);

    $a = $this->postJson("{$this->url}/events", NEW_EVENT)->assertCreated()->assertJsonPath('data.visibility', 'draft')->assertJsonPath('data.status', 'upcoming');
    $b = $this->postJson("{$this->url}/events", NEW_EVENT)->assertCreated();

    expect($a->json('data.slug'))->toBe('harmattan-cup')->and($b->json('data.slug'))->toBe('harmattan-cup-2')
        ->and(AuditLog::where('action', 'event.created')->where('organisation_id', $this->org->id)->count())->toBe(2);
});

it('validates sport, dates and format', function () {
    Sanctum::actingAs($this->organiser, ['*']);

    $this->postJson("{$this->url}/events", array_merge(NEW_EVENT, ['sport' => 'quidditch']))->assertStatus(422)->assertJsonStructure(['errors' => ['sport']]);
    $this->postJson("{$this->url}/events", array_merge(NEW_EVENT, ['end_date' => '2026-12-01']))->assertStatus(422)->assertJsonStructure(['errors' => ['end_date']]);
    $this->postJson("{$this->url}/events", array_merge(NEW_EVENT, ['format' => 'chaos']))->assertStatus(422);
    $this->postJson("{$this->url}/events", ['name' => 'x'])->assertStatus(422);
});

it('only lets members with events.manage write; every member can read', function (string $role, int $write) {
    $user = $this->memberOf($this->org, 'active', $role);
    $event = ($this->makeEvent)();
    Sanctum::actingAs($user, ['*']);

    $this->getJson("{$this->url}/events")->assertOk();
    $this->getJson("{$this->url}/events/{$event->id}")->assertOk();
    $this->postJson("{$this->url}/events", NEW_EVENT)->assertStatus($write);
    $this->patchJson("{$this->url}/events/{$event->id}", ['name' => 'Renamed'])->assertStatus($write === 201 ? 200 : 403);
    $this->putJson("{$this->url}/events/{$event->id}/visibility", ['visibility' => 'public'])->assertStatus($write === 201 ? 200 : 403);
})->with([['owner', 201], ['staff', 201], ['referee', 403], ['media', 403], ['volunteer', 403], ['viewer', 403]]);

it('cannot change status, visibility, slug or organisation through the edit form', function () {
    $event = ($this->makeEvent)(null, ['visibility' => 'draft', 'published_at' => null]);
    Sanctum::actingAs($this->organiser, ['*']);

    $this->patchJson("{$this->url}/events/{$event->id}", ['name' => 'Ok', 'status' => 'completed'])->assertStatus(422);
    $this->patchJson("{$this->url}/events/{$event->id}", ['name' => 'Ok', 'visibility' => 'public'])->assertStatus(422);
    $this->patchJson("{$this->url}/events/{$event->id}", ['name' => 'Ok', 'slug' => 'hijack', 'organisation_id' => $this->other->id])->assertOk();

    $fresh = $this->tenant()->runAs($this->org->id, fn () => Event::find($event->id));
    expect($fresh->name)->toBe('Ok')->and($fresh->slug)->not->toBe('hijack')->and($fresh->organisation_id)->toBe($this->org->id)->and($fresh->visibility)->toBe('draft');
});

it('does not accept another organisation\'s season or competition', function () {
    $foreignSeason = $this->tenant()->runAs($this->other->id, fn () => tap(new Season(['name' => 'Theirs']))->save());
    Sanctum::actingAs($this->organiser, ['*']);

    $this->postJson("{$this->url}/events", array_merge(NEW_EVENT, ['season_id' => $foreignSeason->id]))->assertStatus(422)->assertJsonStructure(['errors' => ['season_id']]);
});

it('refuses, in the database, an event pointing at another organisation\'s season', function () {
    $foreignSeason = $this->tenant()->runAs($this->other->id, fn () => tap(new Season(['name' => 'Theirs']))->save());

    expect(fn () => $this->tenant()->runAs($this->org->id, fn () => EventFactory::new()->inOrganisation($this->org->id)->create(['season_id' => $foreignSeason->id])))
        ->toThrow(QueryException::class);
});

it('runs the lifecycle: publish, unlist, archive, and refuses publishing an archived event', function () {
    $event = ($this->makeEvent)(null, ['visibility' => 'draft', 'published_at' => null]);
    Sanctum::actingAs($this->organiser, ['*']);
    $base = "{$this->url}/events/{$event->id}";

    $this->putJson("$base/visibility", ['visibility' => 'public'])->assertOk()->assertJsonPath('data.visibility', 'public');
    expect($this->getJson("{$this->url}/events/{$event->id}")->json('data.published_at'))->not->toBeNull();
    $this->putJson("$base/status", ['status' => 'ongoing'])->assertOk();
    $this->putJson("$base/status", ['status' => 'archived'])->assertOk();
    $this->putJson("$base/visibility", ['visibility' => 'public'])->assertStatus(422)->assertJsonPath('code', 'event_archived');
    $this->putJson("$base/status", ['status' => 'nonsense'])->assertStatus(422);
    expect(AuditLog::where('action', 'event.status_changed')->count())->toBe(2);
});

it('deletes an unstarted event but protects history', function () {
    $fresh = ($this->makeEvent)(null, ['status' => 'upcoming']);
    $started = ($this->makeEvent)(null, ['status' => 'ongoing']);
    $done = ($this->makeEvent)(null, ['status' => 'completed']);
    Sanctum::actingAs($this->organiser, ['*']);

    $this->deleteJson("{$this->url}/events/{$fresh->id}")->assertNoContent();
    $this->deleteJson("{$this->url}/events/{$started->id}")->assertStatus(422)->assertJsonPath('code', 'event_has_history');
    $this->deleteJson("{$this->url}/events/{$done->id}")->assertStatus(422);
    expect(Event::withTrashed()->withoutGlobalScopes()->whereKey($fresh->id)->first()->trashed())->toBeTrue()
        ->and(Event::withoutGlobalScopes()->whereKey($done->id)->exists())->toBeTrue();
});

it('hides other organisations\' events (404) in every direction', function () {
    $theirs = ($this->makeEvent)($this->other);
    Sanctum::actingAs($this->organiser, ['*']);

    $this->getJson("{$this->url}/events/{$theirs->id}")->assertNotFound();
    $this->patchJson("{$this->url}/events/{$theirs->id}", ['name' => 'Valid name'])->assertNotFound();
    $this->putJson("{$this->url}/events/{$theirs->id}/status", ['status' => 'ongoing'])->assertNotFound();
    $this->deleteJson("{$this->url}/events/{$theirs->id}")->assertNotFound();
    $this->getJson("/api/v1/organisations/{$this->other->id}/events")->assertNotFound();
    expect($this->getJson("{$this->url}/events")->json('data'))->toBe([]);
});

it('lists and filters the organisation\'s events with pagination', function () {
    ($this->makeEvent)(null, ['status' => 'ongoing']);
    ($this->makeEvent)(null, ['status' => 'archived']);
    ($this->makeEvent)(null, ['status' => 'upcoming']);
    Sanctum::actingAs($this->organiser, ['*']);

    $this->getJson("{$this->url}/events")->assertOk()->assertJsonCount(3, 'data');
    $this->getJson("{$this->url}/events?active=1")->assertOk()->assertJsonCount(2, 'data');
    $this->getJson("{$this->url}/events?status=ongoing")->assertOk()->assertJsonCount(1, 'data');
    $this->getJson("{$this->url}/events?per_page=1")->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('meta.total', 3);
});

it('manages seasons and competitions, and refuses deleting ones that events use', function () {
    Sanctum::actingAs($this->organiser, ['*']);

    $season = $this->postJson("{$this->url}/seasons", ['name' => '2027', 'starts_on' => '2027-01-01', 'ends_on' => '2027-12-31'])->assertCreated()->json('data.id');
    $this->postJson("{$this->url}/seasons", ['name' => '2027'])->assertStatus(422);
    $comp = $this->postJson("{$this->url}/competitions", ['name' => 'Lagos Cup', 'sport_key' => 'football'])->assertCreated()->json('data.id');
    $this->patchJson("{$this->url}/competitions/{$comp}", ['name' => 'Lagos Super Cup'])->assertOk()->assertJsonPath('data.name', 'Lagos Super Cup');

    $this->postJson("{$this->url}/events", array_merge(NEW_EVENT, ['season_id' => $season, 'competition_id' => $comp]))->assertCreated();
    $this->deleteJson("{$this->url}/seasons/{$season}")->assertStatus(422);
    $this->deleteJson("{$this->url}/competitions/{$comp}")->assertStatus(422);
    $this->getJson("{$this->url}/seasons")->assertOk()->assertJsonCount(1, 'data');
    // the other organisation sees none of it
    Sanctum::actingAs($this->memberOf($this->other), ['*']);
    $this->getJson("/api/v1/organisations/{$this->other->id}/seasons")->assertOk()->assertJsonCount(0, 'data');
    $this->patchJson("/api/v1/organisations/{$this->other->id}/seasons/{$season}", ['name' => 'x'])->assertNotFound();
});
