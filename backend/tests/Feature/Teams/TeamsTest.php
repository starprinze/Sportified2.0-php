<?php

use App\Modules\Teams\Models\EventTeam;
use App\Modules\Teams\Models\Player;
use App\Modules\Teams\Models\RosterEntry;
use App\Modules\Teams\Models\Team;
use Database\Factories\EventFactory;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;

beforeEach(function () {
    $this->org = $this->makeOrganisation();
    $this->in = fn (Closure $f) => $this->tenant()->runAs($this->org->id, $f);
    $this->event = $this->tenant()->runAs($this->org->id, fn () => EventFactory::new()->inOrganisation($this->org->id)->create());
    $this->base = "/api/v1/organisations/{$this->org->id}";
    $this->as = fn (string $role = 'organiser') => Sanctum::actingAs($this->memberOf($this->org, 'active', $role), ['*']);
    $this->enter = fn (array $body) => $this->postJson("{$this->base}/events/{$this->event->id}/entries", $body);
});

it('registers a team: creates the identity and the event entry', function () {
    ($this->as)();
    $res = ($this->enter)(['name' => 'Lions FC', 'captain' => 'Ada', 'department' => 'Law'])->assertCreated();

    expect($res->json('data.name'))->toBe('Lions FC')
        ->and(($this->in)(fn () => Team::count()))->toBe(1)->and(($this->in)(fn () => EventTeam::count()))->toBe(1);
});

it('never merges teams by name: a same-name team needs an explicit choice', function () {
    ($this->as)();
    ($this->enter)(['name' => 'Lions FC'])->assertCreated();

    $dup = ($this->enter)(['name' => '  lions fc '])->assertStatus(409)->assertJsonPath('code', 'possible_duplicate');
    expect($dup->json('meta.candidates'))->toHaveCount(1)->and(($this->in)(fn () => EventTeam::count()))->toBe(1);

    // Explicitly a different team of the same name -> two identities.
    ($this->enter)(['name' => 'Lions FC', 'confirm_new' => true])->assertCreated();
    expect(($this->in)(fn () => Team::count()))->toBe(2)->and(($this->in)(fn () => EventTeam::count()))->toBe(2);
});

it('lets an existing team be entered in another event by explicit id, once per event', function () {
    ($this->as)();
    $teamId = ($this->enter)(['name' => 'Lions FC'])->json('data.team_id');
    $other = $this->tenant()->runAs($this->org->id, fn () => EventFactory::new()->inOrganisation($this->org->id)->create());

    $this->postJson("{$this->base}/events/{$other->id}/entries", ['team' => $teamId])->assertCreated();
    $this->postJson("{$this->base}/events/{$other->id}/entries", ['team' => $teamId])->assertStatus(422)->assertJsonPath('code', 'already_entered');
    expect(($this->in)(fn () => Team::count()))->toBe(1)->and(($this->in)(fn () => EventTeam::count()))->toBe(2);
});

it('refuses a foreign team id, and entries for completed events', function () {
    ($this->as)();
    $otherOrg = $this->makeOrganisation();
    $foreign = $this->tenant()->runAs($otherOrg->id, fn () => tap(new Team(['name' => 'Outsiders']))->save());
    $this->postJson("{$this->base}/events/{$this->event->id}/entries", ['team' => $foreign->id])->assertNotFound();

    $done = $this->tenant()->runAs($this->org->id, fn () => EventFactory::new()->inOrganisation($this->org->id)->create(['status' => 'completed']));
    $this->postJson("{$this->base}/events/{$done->id}/entries", ['name' => 'Late FC'])->assertStatus(422)->assertJsonPath('code', 'event_closed');
});

it('requires teams.manage to write, but any member can read', function () {
    ($this->as)('viewer');
    ($this->enter)(['name' => 'Lions FC'])->assertForbidden();
    $this->getJson("{$this->base}/events/{$this->event->id}/entries")->assertOk();
});

it('does not mass-assign event_id, team_id, status or organisation', function () {
    ($this->as)();
    $res = ($this->enter)(['name' => 'Lions FC', 'status' => 'withdrawn', 'event_id' => (string) Str::uuid(), 'organisation_id' => (string) Str::uuid()])->assertCreated();
    $entry = ($this->in)(fn () => EventTeam::findOrFail($res->json('data.id')));

    expect($entry->status)->toBe('active')->and($entry->event_id)->toBe($this->event->id)->and($entry->organisation_id)->toBe($this->org->id);
});

describe('rosters', function () {
    beforeEach(function () {
        ($this->as)();
        $this->a = ($this->enter)(['name' => 'Alpha'])->json('data.id');
        $this->b = ($this->enter)(['name' => 'Beta'])->json('data.id');
        $this->add = fn (string $entry, array $body) => $this->postJson("{$this->base}/entries/{$entry}/roster", $body);
    });

    it('adds players with unique jersey numbers per roster', function () {
        ($this->add)($this->a, ['name' => 'Ada', 'jersey_number' => 9])->assertCreated();
        ($this->add)($this->a, ['name' => 'Bola', 'jersey_number' => 9])->assertStatus(422)->assertJsonPath('code', 'jersey_taken');
        ($this->add)($this->b, ['name' => 'Chi', 'jersey_number' => 9])->assertCreated(); // another roster may reuse it
        ($this->add)($this->a, ['name' => 'Dayo'])->assertCreated();
        ($this->add)($this->a, ['name' => 'Efe'])->assertCreated(); // no number is fine, repeatedly
    });

    it('does not merge players by name and keeps one team per player per event', function () {
        $first = ($this->add)($this->a, ['name' => 'Ada'])->assertCreated()->json('data');
        ($this->add)($this->b, ['name' => 'ada'])->assertStatus(409)->assertJsonPath('code', 'possible_duplicate');
        ($this->add)($this->b, ['player' => $first['player_id']])->assertStatus(422)->assertJsonPath('code', 'player_already_rostered');
        ($this->add)($this->b, ['name' => 'ada', 'confirm_new' => true])->assertCreated();
        expect(($this->in)(fn () => Player::count()))->toBe(2);
    });

    it('keeps a single captain per team', function () {
        $x = ($this->add)($this->a, ['name' => 'Ada', 'is_captain' => true])->json('data.id');
        $y = ($this->add)($this->a, ['name' => 'Bola', 'is_captain' => true])->json('data.id');

        expect(($this->in)(fn () => RosterEntry::findOrFail($x))->is_captain)->toBeFalse()->and(($this->in)(fn () => RosterEntry::findOrFail($y))->is_captain)->toBeTrue();
    });

    it('transfers a player within the event, frees the captaincy and respects jersey clashes', function () {
        $row = ($this->add)($this->a, ['name' => 'Ada', 'jersey_number' => 5, 'is_captain' => true])->json('data.id');
        ($this->add)($this->b, ['name' => 'Bola', 'jersey_number' => 5]);

        $this->postJson("{$this->base}/roster/{$row}/transfer", ['to' => $this->b])->assertStatus(422)->assertJsonPath('code', 'jersey_taken');
        $this->patchJson("{$this->base}/roster/{$row}", ['jersey_number' => 6])->assertOk();
        $this->postJson("{$this->base}/roster/{$row}/transfer", ['to' => $this->b])->assertOk()->assertJsonPath('data.team_id', $this->b);
        expect(($this->in)(fn () => RosterEntry::findOrFail($row))->is_captain)->toBeFalse();
    });

    it('refuses transfers to another event and to withdrawn teams', function () {
        $row = ($this->add)($this->a, ['name' => 'Ada'])->json('data.id');
        $other = $this->tenant()->runAs($this->org->id, fn () => EventFactory::new()->inOrganisation($this->org->id)->create());
        $far = $this->postJson("{$this->base}/events/{$other->id}/entries", ['name' => 'Gamma'])->json('data.id');
        $this->postJson("{$this->base}/roster/{$row}/transfer", ['to' => $far])->assertStatus(422)->assertJsonPath('code', 'different_event');

        $this->putJson("{$this->base}/entries/{$this->b}/status", ['status' => 'withdrawn'])->assertOk();
        $this->postJson("{$this->base}/roster/{$row}/transfer", ['to' => $this->b])->assertStatus(422)->assertJsonPath('code', 'entry_withdrawn');
        ($this->add)($this->b, ['name' => 'Zed'])->assertStatus(422);
    });

    it('removes a roster row but keeps the player identity', function () {
        $row = ($this->add)($this->a, ['name' => 'Ada'])->json('data.id');
        $this->deleteJson("{$this->base}/roster/{$row}")->assertNoContent();
        expect(($this->in)(fn () => RosterEntry::count()))->toBe(0)->and(($this->in)(fn () => Player::count()))->toBe(1);
    });

    it('deletes an entry only before the event starts; later it must be withdrawn', function () {
        $this->deleteJson("{$this->base}/entries/{$this->b}")->assertNoContent();
        $this->tenant()->runAs($this->org->id, fn () => $this->event->forceFill(['status' => 'ongoing'])->save());
        $this->deleteJson("{$this->base}/entries/{$this->a}")->assertStatus(422)->assertJsonPath('code', 'entry_locked');
        expect(($this->in)(fn () => EventTeam::count()))->toBe(1);
    });
});

describe('public pages', function () {
    it('shows rosters of visible events through an allow-list, and 404 for drafts', function () {
        ($this->as)();
        $entry = ($this->enter)(['name' => 'Lions FC', 'captain' => 'Ada', 'roster_notes' => 'SECRET NOTE'])->json('data.id');
        $this->postJson("{$this->base}/entries/{$entry}/roster", ['name' => 'Ada', 'jersey_number' => 1]);
        auth()->forgetGuards();

        $list = $this->getJson("/api/v1/events/{$this->event->id}/teams")->assertOk();
        expect($list->json('data.0.players.0.name'))->toBe('Ada')
            ->and($list->getContent())->not->toContain('SECRET NOTE')->not->toContain($this->org->id);
        $this->getJson("/api/v1/events/{$this->event->id}/teams/{$entry}")->assertOk()->assertJsonPath('data.name', 'Lions FC');
        $this->getJson("/api/v1/events/{$this->event->id}")->assertJsonPath('data.teams_count', 1);

        $draft = $this->tenant()->runAs($this->org->id, fn () => EventFactory::new()->inOrganisation($this->org->id)->create(['visibility' => 'draft']));
        $this->getJson("/api/v1/events/{$draft->id}/teams")->assertNotFound();
    });
});

it('serves a public team page by entry id with the same team identity across events, never by name', function () {
    ($this->as)();
    $first = ($this->enter)(['name' => 'Lions FC'])->json('data');
    $other = $this->tenant()->runAs($this->org->id, fn () => EventFactory::new()->inOrganisation($this->org->id)->create());
    $second = $this->postJson("{$this->base}/events/{$other->id}/entries", ['team' => $first['team_id']])->json('data');
    // Same name but a different team: must not appear as an appearance.
    $this->postJson("{$this->base}/events/{$other->id}/entries", ['name' => 'Lions FC', 'confirm_new' => true])->assertCreated();
    auth()->forgetGuards();

    $res = $this->getJson("/api/v1/teams/{$first['id']}")->assertOk();
    expect($res->json('data.team.name'))->toBe('Lions FC')->and($res->json('data.event.id'))->toBe($this->event->id)
        ->and(collect($res->json('data.appearances'))->pluck('id')->all())->toBe([$second['id']]);

    $draft = $this->tenant()->runAs($this->org->id, fn () => EventFactory::new()->inOrganisation($this->org->id)->create(['visibility' => 'draft']));
    ($this->as)();
    $hidden = $this->postJson("{$this->base}/events/{$draft->id}/entries", ['name' => 'Ghosts'])->json('data.id');
    auth()->forgetGuards();
    $this->getJson("/api/v1/teams/{$hidden}")->assertNotFound();
    $this->getJson('/api/v1/teams/not-a-uuid')->assertNotFound();
});
