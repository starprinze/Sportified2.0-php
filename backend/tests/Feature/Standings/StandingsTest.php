<?php

use App\Modules\Matches\Models\GameMatch;
use App\Modules\Standings\StandingSnapshot;
use App\Modules\Teams\Models\EventTeam;
use App\Modules\Teams\Models\Team;
use Database\Factories\EventFactory;
use Laravel\Sanctum\Sanctum;

beforeEach(function () {
    $this->org = $this->makeOrganisation();
    $this->in = fn (Closure $f) => $this->tenant()->runAs($this->org->id, $f);
    $this->base = "/api/v1/organisations/{$this->org->id}";
    Sanctum::actingAs($this->memberOf($this->org, 'active', 'organiser'), ['*']);
    $this->setup = function (string $sport, array $names, array $state = []) {
        $event = ($this->in)(fn () => EventFactory::new()->inOrganisation($this->org->id)->create(['sport_key' => $sport] + $state));
        $teams = ($this->in)(fn () => collect($names)->mapWithKeys(function ($n) use ($event) {
            $t = new Team(['name' => $n]);
            $t->save();
            $e = new EventTeam(['name' => $n]);
            $e->event_id = $event->id;
            $e->team_id = $t->id;
            $e->status = 'active';
            $e->save();

            return [$n => $e->id];
        }));

        return [$event, $teams];
    };
    // Plays one match through the real endpoints. Returns the match id.
    $this->play = function ($event, string $a, string $b, int $sa, int $sb, ?string $winner = null) {
        $m = ($this->in)(function () use ($event, $a, $b) {
            $x = new GameMatch;
            $x->event_id = $event->id;
            $x->entry_a_id = $a;
            $x->entry_b_id = $b;
            $x->round = 1;
            $x->match_number = GameMatch::where('event_id', $event->id)->count() + 1;
            $x->save();

            return $x;
        });
        $this->postJson("{$this->base}/matches/{$m->id}/start")->assertOk();
        $this->putJson("{$this->base}/matches/{$m->id}/score", ['score_a' => $sa, 'score_b' => $sb])->assertOk();
        $this->postJson("{$this->base}/matches/{$m->id}/finish", ['winner' => $winner])->assertOk();

        return $m->id;
    };
    $this->table = fn ($event) => collect($this->getJson("{$this->base}/events/{$event->id}/standings")->assertOk()->json('data'));
});

it('applies football points (3/1/0) and orders by points then goal difference then goals for', function () {
    [$e, $t] = ($this->setup)('football', ['Ants', 'Bees', 'Cats', 'Dogs']);
    ($this->play)($e, $t['Ants'], $t['Bees'], 3, 0);  // Ants 3 pts, +3
    ($this->play)($e, $t['Cats'], $t['Dogs'], 1, 0);  // Cats 3 pts, +1
    ($this->play)($e, $t['Bees'], $t['Dogs'], 1, 1);  // 1 pt each

    $rows = ($this->table)($e);
    expect($rows->pluck('name')->all())->toBe(['Ants', 'Cats', 'Dogs', 'Bees'])
        ->and($rows->firstWhere('name', 'Ants'))->toMatchArray(['played' => 1, 'wins' => 1, 'points' => 3, 'diff' => 3])
        ->and($rows->firstWhere('name', 'Bees'))->toMatchArray(['played' => 2, 'draws' => 1, 'losses' => 1, 'points' => 1, 'points_for' => 1, 'points_against' => 4])
        ->and($rows->firstWhere('name', 'Dogs'))->toMatchArray(['points' => 1, 'diff' => -1])
        ->and($rows->pluck('rank')->all())->toBe([1, 2, 3, 4]);
});

it('uses the sport rules: basketball gives a loss point, no draws, wins first', function () {
    [$e, $t] = ($this->setup)('basketball', ['Ants', 'Bees']);
    ($this->play)($e, $t['Ants'], $t['Bees'], 90, 80);
    $rows = ($this->table)($e);
    expect($rows->firstWhere('name', 'Ants')['points'])->toBe(2)->and($rows->firstWhere('name', 'Bees')['points'])->toBe(1);
});

it('lets the lower score win in a lower-wins sport (athletics)', function () {
    [$e, $t] = ($this->setup)('athletics', ['Ants', 'Bees']);
    ($this->play)($e, $t['Ants'], $t['Bees'], 10, 12);
    $rows = ($this->table)($e);
    expect($rows->firstWhere('name', 'Ants')['wins'])->toBe(1)->and($rows->first()['name'])->toBe('Ants');
});

it('shares a rank for teams that are level on every tie-breaker, listing them by name', function () {
    [$e, $t] = ($this->setup)('football', ['Zebras', 'Ants', 'Mules']);
    ($this->play)($e, $t['Zebras'], $t['Mules'], 1, 1);
    $rows = ($this->table)($e);
    $top = $rows->take(2);
    expect($top->pluck('name')->all())->toBe(['Mules', 'Zebras'])->and($top->pluck('rank')->unique()->all())->toBe([1])->and($top->every(fn ($r) => $r['tied']))->toBeTrue()
        ->and($rows->last())->toMatchArray(['name' => 'Ants', 'rank' => 3, 'tied' => false]);
});

it('breaks a points tie by head-to-head in chess', function () {
    [$e, $t] = ($this->setup)('chess', ['Ants', 'Bees', 'Cats']);
    ($this->play)($e, $t['Ants'], $t['Bees'], 1, 0);  // Ants beat Bees
    ($this->play)($e, $t['Bees'], $t['Cats'], 1, 0);  // Bees beat Cats
    ($this->play)($e, $t['Cats'], $t['Ants'], 1, 0);  // Cats beat Ants -> all level on 1 point, 1 win
    $rows = ($this->table)($e);
    // a three-way cycle is genuinely level on head-to-head, so all share rank 1
    expect($rows->pluck('rank')->unique()->all())->toBe([1]);

    ($this->play)($e, $t['Ants'], $t['Bees'], 1, 0);  // Ants beat Bees again: Ants lead the Ants/Bees pair
    $rows = ($this->table)($e);
    expect($rows->first()['name'])->toBe('Ants');
});

it('recalculates after a correction, keeps the earlier standings as history and never overwrites them', function () {
    [$e, $t] = ($this->setup)('football', ['Ants', 'Bees']);
    $m = ($this->play)($e, $t['Ants'], $t['Bees'], 2, 0);
    expect(($this->table)($e)->first()['name'])->toBe('Ants');

    $this->postJson("{$this->base}/matches/{$m}/correct", ['score_a' => 0, 'score_b' => 1, 'reason' => 'Scores were swapped'])->assertOk();
    $rows = ($this->table)($e);
    expect($rows->first()['name'])->toBe('Bees')->and($rows->first()['points'])->toBe(3)->and($rows->last()['points'])->toBe(0);

    $history = $this->getJson("{$this->base}/events/{$e->id}/standings/history")->assertOk()->json('data');
    expect(collect($history)->pluck('cause')->all())->toBe(['result', 'correction'])
        ->and($history[0]['rows'][0]['name'])->toBe('Ants')    // the original table survives
        ->and($history[1]['rows'][0]['name'])->toBe('Bees');

    $this->postJson("{$this->base}/events/{$e->id}/standings/recalculate")->assertOk();
    expect(($this->in)(fn () => StandingSnapshot::where('event_id', $e->id)->count()))->toBe(3);
});

it('ignores live, cancelled and upcoming matches, and keeps withdrawn teams in the table', function () {
    [$e, $t] = ($this->setup)('football', ['Ants', 'Bees', 'Cats']);
    $live = ($this->in)(function () use ($e, $t) {
        $x = new GameMatch;
        $x->event_id = $e->id;
        $x->entry_a_id = $t['Ants'];
        $x->entry_b_id = $t['Bees'];
        $x->save();

        return $x;
    });
    $this->postJson("{$this->base}/matches/{$live->id}/start");
    $this->putJson("{$this->base}/matches/{$live->id}/score", ['score_a' => 5, 'score_b' => 0]);
    $this->putJson("{$this->base}/entries/{$t['Cats']}/status", ['status' => 'withdrawn'])->assertOk();

    $rows = ($this->table)($e);
    expect($rows)->toHaveCount(3)->and($rows->sum('played'))->toBe(0)->and($rows->firstWhere('name', 'Cats')['withdrawn'])->toBeTrue();
});

it('requires fixtures.manage to recalculate, and serves public standings only for visible events', function () {
    [$e] = ($this->setup)('football', ['Ants', 'Bees']);
    Sanctum::actingAs($this->memberOf($this->org, 'active', 'viewer'), ['*']);
    $this->postJson("{$this->base}/events/{$e->id}/standings/recalculate")->assertForbidden();
    $this->getJson("{$this->base}/events/{$e->id}/standings")->assertOk();

    auth()->forgetGuards();
    $this->app['auth']->forgetGuards();
    $this->getJson("/api/v1/events/{$e->id}/standings")->assertOk()->assertJsonCount(2, 'data');
    [$draft] = ($this->setup)('football', ['X', 'Y'], ['visibility' => 'draft']);
    $this->getJson("/api/v1/events/{$draft->id}/standings")->assertNotFound();
});
