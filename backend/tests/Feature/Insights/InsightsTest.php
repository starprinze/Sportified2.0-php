<?php

use App\Models\User;
use App\Modules\Matches\Models\GameMatch;
use App\Modules\Teams\Models\EventTeam;
use App\Modules\Teams\Models\Team;
use Database\Factories\EventFactory;
use Laravel\Sanctum\Sanctum;

beforeEach(function () {
    $this->org = $this->makeOrganisation();
    $this->in = fn (Closure $f) => $this->tenant()->runAs($this->org->id, $f);
    $this->event = ($this->in)(fn () => EventFactory::new()->inOrganisation($this->org->id)->create());
    $this->match = ($this->in)(function () {
        $ids = collect(['Reds', 'Blues'])->map(function ($n) {
            $t = new Team(['name' => $n]);
            $t->save();
            $e = new EventTeam(['name' => $n]);
            $e->event_id = $this->event->id;
            $e->team_id = $t->id;
            $e->status = 'active';
            $e->save();

            return $e->id;
        });
        $m = new GameMatch;
        $m->event_id = $this->event->id;
        $m->entry_a_id = $ids[0];
        $m->entry_b_id = $ids[1];
        $m->save();

        return $m;
    });
});

it('requires sign-in', function () {
    $this->getJson('/api/v1/me/overview')->assertUnauthorized();
    $this->getJson('/api/v1/admin/overview')->assertUnauthorized();
});

it('gives the organisation overview only to members of that organisation', function () {
    Sanctum::actingAs($this->memberOf($this->org, 'active', 'viewer'), ['*']);
    $d = $this->getJson("/api/v1/organisations/{$this->org->id}/overview")->assertOk()->json('data');
    expect($d['counts']['events'])->toBe(1)->and($d['counts']['teams'])->toBe(2)->and($d['org']['id'])->toBe($this->org->id);

    $other = $this->makeOrganisation();
    Sanctum::actingAs($this->memberOf($other, 'active', 'organiser'), ['*']);
    $this->getJson("/api/v1/organisations/{$this->org->id}/overview")->assertNotFound();
    expect($this->getJson("/api/v1/organisations/{$other->id}/overview")->assertOk()->json('data.counts.events'))->toBe(0);
});

it('restricts the platform overview to platform administrators', function () {
    Sanctum::actingAs($this->memberOf($this->org, 'active', 'organiser'), ['*']);
    $this->getJson('/api/v1/admin/overview')->assertForbidden();
    Sanctum::actingAs($this->platformAdmin(), ['*']);
    $d = $this->getJson('/api/v1/admin/overview')->assertOk()->json('data');
    expect($d['events'])->toBeGreaterThanOrEqual(1)->and($d['organisations'])->toBeGreaterThanOrEqual(1)->and($d['organisation_list'])->not->toBeEmpty();
});

it('returns only the caller\'s own predictions and points', function () {
    $me = User::factory()->create(['username' => 'ada']);
    $them = User::factory()->create();
    Sanctum::actingAs($me, ['*']);
    $this->putJson("/api/v1/matches/{$this->match->id}/prediction", ['choice' => 'team_a'])->assertOk();
    Sanctum::actingAs($them, ['*']);
    $this->putJson("/api/v1/matches/{$this->match->id}/prediction", ['choice' => 'team_b'])->assertOk();

    Sanctum::actingAs($me, ['*']);
    $d = $this->getJson('/api/v1/me/overview')->assertOk()->json('data');
    expect($d['username'])->toBe('ada')->and($d['history'])->toHaveCount(1)->and($d['history'][0]['prediction'])->toBe('team_a')
        ->and($d['history'][0]['match']['team_a']['name'])->toBe('Reds')->and($d['points'])->toBe(0);
});
