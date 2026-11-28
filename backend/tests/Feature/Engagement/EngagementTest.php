<?php

use App\Modules\Engagement\Models\Commentary;
use App\Modules\Matches\Models\GameMatch;
use App\Modules\Teams\Models\EventTeam;
use App\Modules\Teams\Models\Team;
use Database\Factories\EventFactory;
use Laravel\Sanctum\Sanctum;

beforeEach(function () {
    $this->org = $this->makeOrganisation();
    $this->in = fn (Closure $f) => $this->tenant()->runAs($this->org->id, $f);
    $this->base = "/api/v1/organisations/{$this->org->id}";
    $this->mk = function (string $visibility = 'public') {
        return ($this->in)(function () use ($visibility) {
            $ev = EventFactory::new()->inOrganisation($this->org->id)->create(['visibility' => $visibility]);
            $ids = collect(['A', 'B'])->map(function ($n) use ($ev) {
                $t = new Team(['name' => $n]);
                $t->save();
                $e = new EventTeam(['name' => $n]);
                $e->event_id = $ev->id;
                $e->team_id = $t->id;
                $e->status = 'active';
                $e->save();

                return $e->id;
            });
            $m = new GameMatch;
            $m->event_id = $ev->id;
            $m->entry_a_id = $ids[0];
            $m->entry_b_id = $ids[1];
            $m->save();

            return $m;
        });
    };
    $this->match = ($this->mk)();
    $this->cid = 'browser-token-0001';
});

it('lets anyone react once per emoji and counts each browser separately', function () {
    $url = "/api/v1/matches/{$this->match->id}/reactions";
    $this->postJson($url, ['emoji' => '🔥', 'client_id' => $this->cid])->assertCreated();
    $this->postJson($url, ['emoji' => '🔥', 'client_id' => $this->cid])->assertCreated();   // idempotent
    $this->postJson($url, ['emoji' => '🔥', 'client_id' => 'another-browser-02'])->assertCreated();
    expect($this->getJson($url)->assertOk()->json('data'))->toHaveCount(2);
});

it('rejects unknown emoji, malformed client ids and hidden matches', function () {
    $url = "/api/v1/matches/{$this->match->id}/reactions";
    $this->postJson($url, ['emoji' => '💣', 'client_id' => $this->cid])->assertStatus(422);
    $this->postJson($url, ['emoji' => '🔥', 'client_id' => 'x'])->assertStatus(422);
    $this->postJson($url, ['emoji' => '🔥', 'client_id' => 'bad id with spaces!'])->assertStatus(422);
    $draft = ($this->mk)('draft');
    $this->postJson("/api/v1/matches/{$draft->id}/reactions", ['emoji' => '🔥', 'client_id' => $this->cid])->assertNotFound();
    $this->getJson("/api/v1/matches/{$draft->id}/reactions")->assertNotFound();
    $this->getJson("/api/v1/matches/{$draft->id}/commentary")->assertNotFound();
});

it('lets commentary managers write and delete, and shows it publicly in order', function () {
    Sanctum::actingAs($this->memberOf($this->org, 'active', 'viewer'), ['*']);
    $this->postJson("{$this->base}/matches/{$this->match->id}/commentary", ['body' => 'x', 'event_type' => 'note'])->assertForbidden();

    Sanctum::actingAs($this->memberOf($this->org, 'active', 'referee'), ['*']);
    $this->postJson("{$this->base}/matches/{$this->match->id}/commentary", ['body' => 'x', 'event_type' => 'hack'])->assertStatus(422);
    $id = $this->postJson("{$this->base}/matches/{$this->match->id}/commentary", ['body' => ' Kick off ', 'event_type' => 'note', 'minute' => 1])->assertCreated()->json('data.id');
    $this->postJson("{$this->base}/matches/{$this->match->id}/commentary", ['body' => 'Goal!', 'event_type' => 'goal', 'minute' => 9])->assertCreated();

    app('auth')->forgetGuards();
    $public = $this->getJson("/api/v1/matches/{$this->match->id}/commentary")->assertOk()->json('data');
    expect(collect($public)->pluck('body')->all())->toBe(['Kick off', 'Goal!']);

    Sanctum::actingAs($this->memberOf($this->org, 'active', 'referee'), ['*']);
    $this->deleteJson("{$this->base}/commentary/{$id}")->assertNoContent();
    expect(($this->in)(fn () => Commentary::count()))->toBe(1);
});

it('cannot write to or delete another organisation\'s commentary', function () {
    $other = $this->makeOrganisation();
    $mine = ($this->in)(function () {
        $c = new Commentary(['body' => 'mine']);
        $c->match_id = $this->match->id;
        $c->event_type = 'note';
        $c->save();

        return $c;
    });
    Sanctum::actingAs($this->memberOf($other, 'active', 'organiser'), ['*']);
    $this->postJson("/api/v1/organisations/{$other->id}/matches/{$this->match->id}/commentary", ['body' => 'x', 'event_type' => 'note'])->assertNotFound();
    $this->deleteJson("/api/v1/organisations/{$other->id}/commentary/{$mine->id}")->assertNotFound();
});
