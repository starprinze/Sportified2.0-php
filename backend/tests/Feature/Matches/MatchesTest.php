<?php

use App\Modules\Matches\Http\Resources\PublicMatchResource;
use App\Modules\Matches\Models\GameMatch;
use App\Modules\Matches\Models\ResultRevision;
use App\Modules\Teams\Models\EventTeam;
use App\Modules\Teams\Models\Team;
use Database\Factories\EventFactory;
use Laravel\Sanctum\Sanctum;

beforeEach(function () {
    $this->org = $this->makeOrganisation();
    $this->in = fn (Closure $f) => $this->tenant()->runAs($this->org->id, $f);
    $this->mkEvent = fn (array $state = []) => ($this->in)(fn () => EventFactory::new()->inOrganisation($this->org->id)->create($state));
    $this->event = ($this->mkEvent)();
    $this->base = "/api/v1/organisations/{$this->org->id}";
    $this->as = fn (string $role = 'organiser') => Sanctum::actingAs($this->memberOf($this->org, 'active', $role), ['*']);
    $this->teams = function (int $n, $event = null) {
        $event ??= $this->event;

        return ($this->in)(function () use ($n, $event) {
            return collect(range(1, $n))->map(function ($i) use ($event) {
                $t = new Team(['name' => "Team $i"]);
                $t->save();
                $e = new EventTeam(['name' => "Team $i"]);
                $e->event_id = $event->id;
                $e->team_id = $t->id;
                $e->status = 'active';
                $e->save();

                return $e;
            });
        });
    };
    $this->generate = fn (string $format, $event = null) => $this->postJson("{$this->base}/events/".($event ?? $this->event)->id.'/fixtures', ['format' => $format]);
    $this->matches = fn ($event = null) => ($this->in)(fn () => GameMatch::where('event_id', ($event ?? $this->event)->id)->orderBy('round')->orderBy('match_number')->get());
    $this->one = function (string $a, string $b, array $state = []) {
        return ($this->in)(function () use ($a, $b, $state) {
            $m = new GameMatch;
            $m->event_id = $this->event->id;
            $m->entry_a_id = $a;
            $m->entry_b_id = $b;
            foreach ($state as $k => $v) {
                $m->{$k} = $v;
            }
            $m->save();

            return $m;
        });
    };
});

describe('fixture generation', function () {
    it('generates a round robin with every pair once', function () {
        ($this->as)();
        ($this->teams)(4);
        ($this->generate)('round_robin')->assertOk()->assertJsonPath('data.matches', 6);
        $pairs = ($this->matches)()->map(fn ($m) => collect([$m->entry_a_id, $m->entry_b_id])->sort()->implode('|'));
        expect($pairs->unique())->toHaveCount(6);
    });

    it('generates a league with home and away legs and handles odd team counts', function () {
        ($this->as)();
        ($this->teams)(5);
        ($this->generate)('league')->assertOk()->assertJsonPath('data.matches', 20);
    });

    it('generates single elimination with byes advanced and links to the next round', function () {
        ($this->as)();
        ($this->teams)(5);
        ($this->generate)('single_elim')->assertOk()->assertJsonPath('data.matches', 7);
        $all = ($this->matches)();
        $byes = $all->where('cancel_reason', 'bye');
        expect($byes)->toHaveCount(3)->and($all->where('round', 3)->first()->next_match_id)->toBeNull()
            ->and($all->where('round', 1)->every(fn ($m) => $m->next_match_id !== null))->toBeTrue();
        // each bye winner is already placed in round 2
        $placed = $all->where('round', 2)->flatMap(fn ($m) => [$m->entry_a_id, $m->entry_b_id])->filter();
        expect($placed->count())->toBe(3);
    });

    it('refuses unsupported formats instead of faking them', function () {
        ($this->as)();
        ($this->teams)(4);
        ($this->generate)('double_elim')->assertStatus(422)->assertJsonPath('code', 'format_not_supported');
        ($this->generate)('swiss')->assertStatus(422);
    });

    it('never wipes results: regeneration is blocked once any match started, finished or is locked', function () {
        ($this->as)();
        $t = ($this->teams)(4);
        ($this->generate)('round_robin')->assertOk();
        $first = ($this->matches)()->first();
        $this->postJson("{$this->base}/matches/{$first->id}/start")->assertOk();
        ($this->generate)('round_robin')->assertStatus(422)->assertJsonPath('code', 'fixtures_in_progress');
        expect(($this->matches)())->toHaveCount(6);
    });

    it('requires fixtures.manage and two teams', function () {
        ($this->as)('referee');
        ($this->generate)('round_robin')->assertForbidden();
        ($this->as)();
        ($this->generate)('round_robin')->assertStatus(422)->assertJsonPath('code', 'not_enough_teams');
    });
});

describe('lifecycle', function () {
    beforeEach(function () {
        ($this->as)();
        [$this->a, $this->b] = ($this->teams)(2);
        $this->m = ($this->one)($this->a->id, $this->b->id);
        $this->url = fn (string $suffix = '') => "{$this->base}/matches/{$this->m->id}{$suffix}";
        $this->fresh = fn () => ($this->in)(fn () => GameMatch::findOrFail($this->m->id));
    });

    it('moves upcoming to live to finished only through explicit actions', function () {
        $this->putJson(($this->url)('/score'), ['score_a' => 1, 'score_b' => 0])->assertStatus(422)->assertJsonPath('code', 'invalid_transition');
        $this->postJson(($this->url)('/finish'))->assertStatus(422);
        $this->postJson(($this->url)('/start'))->assertOk()->assertJsonPath('data.status', 'live');
        $this->postJson(($this->url)('/start'))->assertStatus(422);
    });

    it('NEVER finishes a match when the score is updated, however large', function () {
        $this->postJson(($this->url)('/start'));
        foreach ([[1, 0], [3, 0], [9999, 0]] as [$a, $b]) {
            $this->putJson(($this->url)('/score'), ['score_a' => $a, 'score_b' => $b])->assertOk()->assertJsonPath('data.status', 'live');
        }
        $m = ($this->fresh)();
        expect($m->status)->toBe('live')->and($m->outcome)->toBeNull()->and($m->winner_entry_id)->toBeNull()->and($m->finished_at)->toBeNull();
    });

    it('finishes explicitly, derives the winner and records revision 1', function () {
        $this->postJson(($this->url)('/start'));
        $this->putJson(($this->url)('/score'), ['score_a' => 2, 'score_b' => 1]);
        $this->postJson(($this->url)('/finish'))->assertOk()->assertJsonPath('data.status', 'finished')->assertJsonPath('data.winner_id', $this->a->id);
        $m = ($this->fresh)();
        expect($m->result_version)->toBe(1)->and(($this->in)(fn () => ResultRevision::where('match_id', $m->id)->count()))->toBe(1);
        $this->postJson(($this->url)('/finish'))->assertStatus(422); // a second click cannot finish it twice
        $this->putJson(($this->url)('/score'), ['score_a' => 5, 'score_b' => 0])->assertStatus(422);
    });

    it('allows a draw only where the sport allows it and the match is not knockout', function () {
        $this->postJson(($this->url)('/start'));
        $this->putJson(($this->url)('/score'), ['score_a' => 1, 'score_b' => 1]);
        $this->postJson(($this->url)('/finish'))->assertOk()->assertJsonPath('data.outcome', 'draw'); // football
    });

    it('rejects a tie in a sport without draws unless a winner is chosen, and rejects a foreign winner', function () {
        ($this->in)(fn () => $this->event->forceFill([])->save());
        $bball = ($this->mkEvent)(['sport_key' => 'basketball']);
        [$x, $y] = ($this->teams)(2, $bball);
        $m = ($this->in)(function () use ($bball, $x, $y) {
            $m = new GameMatch;
            $m->event_id = $bball->id;
            $m->entry_a_id = $x->id;
            $m->entry_b_id = $y->id;
            $m->save();

            return $m;
        });
        $this->postJson("{$this->base}/matches/{$m->id}/start");
        $this->putJson("{$this->base}/matches/{$m->id}/score", ['score_a' => 80, 'score_b' => 80]);
        $this->postJson("{$this->base}/matches/{$m->id}/finish")->assertStatus(422)->assertJsonPath('code', 'tie_needs_winner');
        $this->postJson("{$this->base}/matches/{$m->id}/finish", ['winner' => $this->a->id])->assertStatus(422);
        $this->postJson("{$this->base}/matches/{$m->id}/finish", ['winner' => $y->id])->assertOk()->assertJsonPath('data.winner_id', $y->id);
    });

    it('corrects a result with a reason, keeps history and bumps the version', function () {
        $this->postJson(($this->url)('/start'));
        $this->putJson(($this->url)('/score'), ['score_a' => 2, 'score_b' => 1]);
        $this->postJson(($this->url)('/finish'));
        $this->postJson(($this->url)('/correct'), ['score_a' => 0, 'score_b' => 1])->assertStatus(422); // reason required
        $this->postJson(($this->url)('/correct'), ['score_a' => 0, 'score_b' => 1, 'reason' => 'Own goal credited wrongly'])->assertOk()
            ->assertJsonPath('data.winner_id', $this->b->id)->assertJsonPath('data.result_version', 2);
        $rev = $this->getJson(($this->url)('/revisions'))->assertOk()->json('data');
        expect($rev)->toHaveCount(2)->and($rev[0]['score_a'])->toBe(2)->and($rev[1]['reason'])->toBe('Own goal credited wrongly');
    });

    it('cancels upcoming and live matches but not finished ones, with a reason', function () {
        $this->postJson(($this->url)('/cancel'), [])->assertStatus(422);
        $this->postJson(($this->url)('/cancel'), ['reason' => 'Pitch flooded'])->assertOk()->assertJsonPath('data.status', 'cancelled');
        $this->postJson(($this->url)('/start'))->assertStatus(422);

        $n = ($this->one)($this->a->id, $this->b->id, ['round' => 2]);
        $this->postJson("{$this->base}/matches/{$n->id}/start");
        $this->putJson("{$this->base}/matches/{$n->id}/score", ['score_a' => 1, 'score_b' => 0]);
        $this->postJson("{$this->base}/matches/{$n->id}/finish");
        $this->postJson("{$this->base}/matches/{$n->id}/cancel", ['reason' => 'Changed my mind'])->assertStatus(422);
    });

    it('lets a referee run the match but not arrange or correct fixtures', function () {
        ($this->as)('referee');
        $this->postJson(($this->url)('/start'))->assertOk();
        $this->putJson(($this->url)('/score'), ['score_a' => 1, 'score_b' => 0])->assertOk();
        $this->postJson(($this->url)('/finish'))->assertOk();
        $this->postJson(($this->url)('/correct'), ['score_a' => 0, 'score_b' => 2, 'reason' => 'trying'])->assertForbidden();
        $this->postJson(($this->url)('/cancel'), ['reason' => 'trying'])->assertForbidden();
        ($this->as)('viewer');
        $this->postJson(($this->url)('/start'))->assertForbidden();
        $this->getJson(($this->url)())->assertOk();
    });

    it('sets an in-play phase only while live, and allows a recap after the match', function () {
        $this->putJson(($this->url)('/phase'), ['phase' => 'halftime'])->assertStatus(422);
        $this->postJson(($this->url)('/start'));
        $this->putJson(($this->url)('/phase'), ['phase' => 'halftime'])->assertOk()->assertJsonPath('data.phase', 'halftime')->assertJsonPath('data.status', 'live');
        $this->putJson(($this->url)('/phase'), ['phase' => 'nonsense'])->assertStatus(422);
        $this->putJson(($this->url)('/score'), ['score_a' => 1, 'score_b' => 0]);
        $this->postJson(($this->url)('/finish'))->assertOk();
        $this->patchJson(($this->url)(), ['summary' => 'A tight game.'])->assertOk()->assertJsonPath('data.summary', 'A tight game.');
        $this->patchJson(($this->url)(), ['venue' => 'Elsewhere'])->assertStatus(422)->assertJsonPath('code', 'match_closed');
    });

    it('does not mass-assign status, score or outcome through the schedule endpoint', function () {
        $this->patchJson(($this->url)(), ['venue' => 'Pitch 2', 'status' => 'finished', 'score_a' => 9, 'outcome' => 'team_a', 'winner_entry_id' => $this->a->id])->assertOk();
        $m = ($this->fresh)();
        expect($m->venue)->toBe('Pitch 2')->and($m->status)->toBe('upcoming')->and($m->score_a)->toBeNull()->and($m->outcome)->toBeNull();
    });
});

describe('knockout advancement', function () {
    beforeEach(function () {
        ($this->as)();
        ($this->teams)(4);
        ($this->generate)('single_elim');
        $this->all = fn () => ($this->matches)();
        $this->play = function (GameMatch $m, int $a, int $b) {
            $this->postJson("{$this->base}/matches/{$m->id}/start")->assertOk();
            $this->putJson("{$this->base}/matches/{$m->id}/score", ['score_a' => $a, 'score_b' => $b])->assertOk();

            return $this->postJson("{$this->base}/matches/{$m->id}/finish");
        };
    });

    it('places the winner in the next round and refuses a draw in a knockout', function () {
        [$s1, $s2, $final] = ($this->all)();
        ($this->play)($s1, 1, 1)->assertStatus(422)->assertJsonPath('code', 'tie_needs_winner');
        expect(($this->in)(fn () => GameMatch::findOrFail($s1->id))->status)->toBe('live');
        $this->putJson("{$this->base}/matches/{$s1->id}/score", ['score_a' => 2, 'score_b' => 0])->assertOk();
        $this->postJson("{$this->base}/matches/{$s1->id}/finish")->assertOk();
        $final = ($this->in)(fn () => GameMatch::findOrFail($final->id));
        expect($final->entry_a_id)->toBe($s1->entry_a_id);
    });

    it('re-places the winner when a result is corrected, until the next round has started', function () {
        [$s1, $s2, $final] = ($this->all)();
        ($this->play)($s1, 2, 0)->assertOk();
        $this->postJson("{$this->base}/matches/{$s1->id}/correct", ['score_a' => 0, 'score_b' => 3, 'reason' => 'Swapped scores'])->assertOk();
        expect(($this->in)(fn () => GameMatch::findOrFail($final->id))->entry_a_id)->toBe($s1->entry_b_id);

        ($this->play)($s2, 1, 0)->assertOk();
        ($this->play)(($this->in)(fn () => GameMatch::findOrFail($final->id)), 1, 0)->assertOk();
        // The final is finished now: changing a semi-final winner would rewrite history, so it is refused.
        $this->postJson("{$this->base}/matches/{$s1->id}/correct", ['score_a' => 5, 'score_b' => 0, 'reason' => 'Another fix'])->assertStatus(422)->assertJsonPath('code', 'downstream_started');
        // A correction that keeps the winner is fine.
        $this->postJson("{$this->base}/matches/{$s1->id}/correct", ['score_a' => 0, 'score_b' => 4, 'reason' => 'Margin fix'])->assertOk();
    });
});

it('serves public matches only for visible events and exposes allow-listed fields', function () {
    ($this->as)();
    [$a, $b] = ($this->teams)(2);
    $m = ($this->one)($a->id, $b->id);
    $hidden = ($this->mkEvent)(['visibility' => 'draft']);
    [$h1, $h2] = ($this->teams)(2, $hidden);
    ($this->in)(function () use ($hidden, $h1, $h2) {
        $x = new GameMatch;
        $x->event_id = $hidden->id;
        $x->entry_a_id = $h1->id;
        $x->entry_b_id = $h2->id;
        $x->save();
    });
    auth()->forgetGuards();

    $list = $this->getJson('/api/v1/matches')->assertOk()->json('data');
    expect(collect($list)->pluck('id')->all())->toBe([$m->id])
        ->and(array_keys($list[0]))->toEqualCanonicalizing(PublicMatchResource::FIELDS);
    $this->getJson("/api/v1/events/{$this->event->id}/matches")->assertOk()->assertJsonCount(1, 'data');
    $this->getJson("/api/v1/events/{$hidden->id}/matches")->assertNotFound();
});
