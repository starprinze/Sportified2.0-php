<?php

use App\Models\User;
use App\Modules\Matches\Models\GameMatch;
use App\Modules\Predictions\Actions\SettlePredictions;
use App\Modules\Predictions\Models\PointsLedgerEntry;
use App\Modules\Predictions\Models\Prediction;
use App\Modules\Teams\Models\EventTeam;
use App\Modules\Teams\Models\Team;
use Database\Factories\EventFactory;
use Illuminate\Database\QueryException;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;

beforeEach(function () {
    $this->org = $this->makeOrganisation();
    $this->in = fn (Closure $f) => $this->tenant()->runAs($this->org->id, $f);
    $this->base = "/api/v1/organisations/{$this->org->id}";
    $this->organiser = $this->memberOf($this->org, 'active', 'organiser');
    $this->mkEvent = fn (array $s = []) => ($this->in)(fn () => EventFactory::new()->inOrganisation($this->org->id)->create($s));
    $this->event = ($this->mkEvent)();
    $this->mkMatch = function ($event = null, array $state = []) {
        $event ??= $this->event;

        return ($this->in)(function () use ($event, $state) {
            $ids = collect(['A', 'B'])->map(function ($n) use ($event) {
                $t = new Team(['name' => $n.'-'.uniqid()]);
                $t->save();
                $e = new EventTeam(['name' => $t->name]);
                $e->event_id = $event->id;
                $e->team_id = $t->id;
                $e->status = 'active';
                $e->save();

                return $e->id;
            });
            $m = new GameMatch;
            $m->event_id = $event->id;
            $m->entry_a_id = $ids[0];
            $m->entry_b_id = $ids[1];
            $m->match_number = GameMatch::where('event_id', $event->id)->count() + 1;
            foreach ($state as $k => $v) {
                $m->{$k} = $v;
            }
            $m->save();

            return $m;
        });
    };
    $this->match = ($this->mkMatch)();
    $this->predict = fn (User $u, $match, string $choice) => tap(Sanctum::actingAs($u, ['*']), fn () => null) && true ? $this->putJson("/api/v1/matches/{$match->id}/prediction", ['choice' => $choice]) : null;
    $this->fan = fn (string $name = 'Fan') => User::factory()->create(['name' => $name.' Person', 'username' => strtolower($name).random_int(100, 999)]);
    // Organiser plays a match to a result through the real endpoints.
    $this->run = function ($match, int $a, int $b) {
        Sanctum::actingAs($this->organiser, ['*']);
        $this->postJson("{$this->base}/matches/{$match->id}/start")->assertOk();
        $this->putJson("{$this->base}/matches/{$match->id}/score", ['score_a' => $a, 'score_b' => $b])->assertOk();
        $this->postJson("{$this->base}/matches/{$match->id}/finish")->assertOk();
    };
    $this->board = fn ($event = null) => collect($this->getJson('/api/v1/events/'.($event ?? $this->event)->id.'/leaderboard')->assertOk()->json('data'));
    $this->points = fn (User $u, $match) => ($this->in)(fn () => (int) PointsLedgerEntry::where('match_id', $match->id)->where('user_id', $u->id)->sum('points'));
});

describe('making predictions', function () {
    it('requires sign-in', function () {
        $this->putJson("/api/v1/matches/{$this->match->id}/prediction", ['choice' => 'team_a'])->assertUnauthorized();
        $this->getJson("/api/v1/matches/{$this->match->id}/prediction")->assertUnauthorized();
    });

    it('lets any signed-in user predict (no membership needed), one per match, and change it before close', function () {
        $u = ($this->fan)();
        ($this->predict)($u, $this->match, 'team_a')->assertOk()->assertJsonPath('data.choice', 'team_a');
        ($this->predict)($u, $this->match, 'draw')->assertOk()->assertJsonPath('data.choice', 'draw');
        expect(($this->in)(fn () => Prediction::where('match_id', $this->match->id)->count()))->toBe(1);
        $this->getJson("/api/v1/matches/{$this->match->id}/prediction")->assertOk()->assertJsonPath('data.choice', 'draw');
    });

    it('validates the choice and ignores a client-supplied user or points', function () {
        $u = ($this->fan)();
        $other = ($this->fan)('Other');
        Sanctum::actingAs($u, ['*']);
        $this->putJson("/api/v1/matches/{$this->match->id}/prediction", ['choice' => 'banana'])->assertStatus(422);
        $this->putJson("/api/v1/matches/{$this->match->id}/prediction", ['choice' => 'team_b', 'user_id' => $other->id, 'points_awarded' => 500, 'result' => 'correct'])->assertOk();
        $p = ($this->in)(fn () => Prediction::where('match_id', $this->match->id)->firstOrFail());
        expect($p->user_id)->toBe($u->id)->and($p->points_awarded)->toBe(0)->and($p->result)->toBeNull();
    });

    it('survives a simultaneous duplicate: the unique key leaves one row', function () {
        $u = ($this->fan)();
        ($this->in)(function () use ($u) {
            $p = new Prediction;
            $p->event_id = $this->event->id;
            $p->match_id = $this->match->id;
            $p->user_id = $u->id;
            $p->choice = 'team_a';
            $p->save();
            $dup = new Prediction;
            $dup->event_id = $this->event->id;
            $dup->match_id = $this->match->id;
            $dup->user_id = $u->id;
            $dup->choice = 'team_b';
            expect(fn () => $dup->save())->toThrow(QueryException::class);
        });
    });

    it('closes when the match starts, at kick-off time and at the cut-off, for saves and withdrawals', function () {
        $u = ($this->fan)();
        ($this->predict)($u, $this->match, 'team_a')->assertOk();

        $kick = ($this->mkMatch)(null, ['scheduled_at' => now()->subMinute()]);
        ($this->predict)($u, $kick, 'team_a')->assertStatus(422)->assertJsonPath('code', 'predictions_closed');
        $cut = ($this->mkMatch)(null, ['scheduled_at' => now()->addDay(), 'prediction_deadline' => now()->subSecond()]);
        ($this->predict)($u, $cut, 'team_a')->assertStatus(422);
        $future = ($this->mkMatch)(null, ['scheduled_at' => now()->addDay(), 'prediction_deadline' => now()->addHour()]);
        ($this->predict)($u, $future, 'team_a')->assertOk();

        Sanctum::actingAs($this->organiser, ['*']);
        $this->postJson("{$this->base}/matches/{$this->match->id}/start")->assertOk();
        ($this->predict)($u, $this->match, 'team_b')->assertStatus(422)->assertJsonPath('code', 'predictions_closed');
        $this->deleteJson("/api/v1/matches/{$this->match->id}/prediction")->assertStatus(422);
        expect(($this->in)(fn () => Prediction::where('match_id', $this->match->id)->value('choice')))->toBe('team_a'); // the old pick stands
    });

    it('lets a user withdraw a pick before close', function () {
        $u = ($this->fan)();
        ($this->predict)($u, $this->match, 'team_a');
        $this->deleteJson("/api/v1/matches/{$this->match->id}/prediction")->assertNoContent();
        expect(($this->in)(fn () => Prediction::count()))->toBe(0);
    });

    it('refuses cancelled matches, hidden events and unknown ids', function () {
        $u = ($this->fan)();
        $cancelled = ($this->mkMatch)(null, ['status' => 'cancelled']);
        ($this->predict)($u, $cancelled, 'team_a')->assertStatus(422);
        $draft = ($this->mkEvent)(['visibility' => 'draft']);
        $hidden = ($this->mkMatch)($draft);
        ($this->predict)($u, $hidden, 'team_a')->assertNotFound();
        $this->putJson('/api/v1/matches/'.Str::uuid().'/prediction', ['choice' => 'team_a'])->assertNotFound();
    });

    it('does not let a disabled account predict', function () {
        $u = ($this->fan)();
        $u->forceFill(['disabled_at' => now()])->save();
        ($this->predict)($u, $this->match, 'team_a')->assertStatus(401);
    });
});

describe('scoring', function () {
    it('awards +10 for a correct pick and 0 for a wrong one, only after Finish Match', function () {
        [$right, $wrong, $draw] = [($this->fan)('Right'), ($this->fan)('Wrong'), ($this->fan)('Draw')];
        ($this->predict)($right, $this->match, 'team_a');
        ($this->predict)($wrong, $this->match, 'team_b');
        ($this->predict)($draw, $this->match, 'draw');

        Sanctum::actingAs($this->organiser, ['*']);
        $this->postJson("{$this->base}/matches/{$this->match->id}/start");
        $this->putJson("{$this->base}/matches/{$this->match->id}/score", ['score_a' => 3, 'score_b' => 0]);
        expect(($this->in)(fn () => PointsLedgerEntry::count()))->toBe(0);     // a live score awards nothing
        $this->postJson("{$this->base}/matches/{$this->match->id}/finish")->assertOk();

        expect(($this->points)($right, $this->match))->toBe(10)->and(($this->points)($wrong, $this->match))->toBe(0)->and(($this->points)($draw, $this->match))->toBe(0)
            ->and(($this->in)(fn () => PointsLedgerEntry::count()))->toBe(1);  // zero-point results write no ledger row
        $p = ($this->in)(fn () => Prediction::where('user_id', $wrong->id)->first());
        expect($p->result)->toBe('incorrect');
    });

    it('awards a draw prediction when the match is drawn', function () {
        $u = ($this->fan)();
        ($this->predict)($u, $this->match, 'draw');
        ($this->run)($this->match, 1, 1);
        expect(($this->points)($u, $this->match))->toBe(10);
    });

    it('never awards twice: settling again is a no-op and the ledger key blocks a duplicate row', function () {
        $u = ($this->fan)();
        ($this->predict)($u, $this->match, 'team_a');
        ($this->run)($this->match, 2, 0);

        expect(($this->in)(fn () => app(SettlePredictions::class)->handle($this->match->id)))->toBe(0)
            ->and(($this->in)(fn () => app(SettlePredictions::class)->handle($this->match->id)))->toBe(0)
            ->and(($this->points)($u, $this->match))->toBe(10);

        ($this->in)(function () use ($u) {
            $dup = new PointsLedgerEntry;
            $dup->event_id = $this->event->id;
            $dup->match_id = $this->match->id;
            $dup->prediction_id = Prediction::where('user_id', $u->id)->value('id');
            $dup->user_id = $u->id;
            $dup->kind = 'award';
            $dup->points = 10;
            $dup->result_version = 1;
            expect(fn () => $dup->save())->toThrow(QueryException::class);
        });
    });

    it('reverses and re-awards when a result is corrected, keeping every ledger row', function () {
        [$a, $b] = [($this->fan)('Aaa'), ($this->fan)('Bbb')];
        ($this->predict)($a, $this->match, 'team_a');
        ($this->predict)($b, $this->match, 'team_b');
        ($this->run)($this->match, 2, 0);
        expect(($this->points)($a, $this->match))->toBe(10)->and(($this->points)($b, $this->match))->toBe(0);

        Sanctum::actingAs($this->organiser, ['*']);
        $this->postJson("{$this->base}/matches/{$this->match->id}/correct", ['score_a' => 0, 'score_b' => 1, 'reason' => 'Scores swapped'])->assertOk();
        expect(($this->points)($a, $this->match))->toBe(0)->and(($this->points)($b, $this->match))->toBe(10);
        $rows = ($this->in)(fn () => PointsLedgerEntry::where('match_id', $this->match->id)->orderBy('created_at')->get());
        expect($rows->pluck('kind')->sort()->values()->all())->toBe(['award', 'award', 'reversal'])->and($rows->sum('points'))->toBe(10);

        // Back again, and a correction that keeps the winner: totals stay right, nothing doubles.
        $this->postJson("{$this->base}/matches/{$this->match->id}/correct", ['score_a' => 3, 'score_b' => 0, 'reason' => 'Fixed again'])->assertOk();
        $this->postJson("{$this->base}/matches/{$this->match->id}/correct", ['score_a' => 4, 'score_b' => 0, 'reason' => 'Margin only'])->assertOk();
        expect(($this->points)($a, $this->match))->toBe(10)->and(($this->points)($b, $this->match))->toBe(0)
            ->and(($this->in)(fn () => (int) PointsLedgerEntry::where('match_id', $this->match->id)->sum('points')))->toBe(10);
    });

    it('does not let the app modify a ledger row through mass assignment', function () {
        expect((new PointsLedgerEntry)->getFillable())->toBe([])->and((new Prediction)->getFillable())->toBe([]);
    });
});

describe('leaderboards', function () {
    it('is per event: points in one event never appear in another', function () {
        $u = ($this->fan)('Solo');
        ($this->predict)($u, $this->match, 'team_a');
        ($this->run)($this->match, 1, 0);
        $other = ($this->mkEvent)();

        $one = ($this->board)();
        $two = ($this->board)($other);
        expect($one)->toHaveCount(1)->and($one[0])->toMatchArray(['total_points' => 10, 'correct_predictions' => 1, 'rank' => 1])->and($two)->toHaveCount(0);
    });

    it('ranks by points then correct picks, shares ranks on equal rows, and exposes no e-mail', function () {
        [$a, $b, $c] = [($this->fan)('Alpha'), ($this->fan)('Beta'), ($this->fan)('Gamma')];
        $m2 = ($this->mkMatch)();
        foreach ([[$a, 'team_a', 'team_a'], [$b, 'team_a', 'team_b'], [$c, 'team_a', 'team_b']] as [$u, $p1, $p2]) {
            ($this->predict)($u, $this->match, $p1);
            ($this->predict)($u, $m2, $p2);
        }
        ($this->run)($this->match, 1, 0);
        ($this->run)($m2, 1, 0);
        $rows = ($this->board)();
        // all three got the first right; only Alpha also got the second
        expect($rows->first()['user_id'])->toBe($a->id)->and($rows->first()['total_points'])->toBe(20)
            ->and($rows->slice(1)->pluck('rank')->unique()->all())->toBe([2])->and(json_encode($rows))->not->toContain('@');
        expect(array_keys($rows->first()))->toEqualCanonicalizing(['rank', 'user_id', 'username', 'total_points', 'correct_predictions']);
    });

    it('serves the leaderboard publicly only for visible events, and lets members see drafts', function () {
        $draft = ($this->mkEvent)(['visibility' => 'draft']);
        $this->getJson("/api/v1/events/{$draft->id}/leaderboard")->assertNotFound();
        Sanctum::actingAs($this->organiser, ['*']);
        $this->getJson("{$this->base}/events/{$draft->id}/leaderboard")->assertOk();
    });

    it('lists my predictions with results and counts predictions publicly', function () {
        $u = ($this->fan)();
        ($this->predict)($u, $this->match, 'team_a');
        ($this->run)($this->match, 1, 0);
        Sanctum::actingAs($u, ['*']);
        $mine = $this->getJson("/api/v1/events/{$this->event->id}/predictions/mine")->assertOk()->json('data');
        expect($mine)->toHaveCount(1)->and($mine[0])->toMatchArray(['choice' => 'team_a', 'result' => 'correct', 'points' => 10]);
        app('auth')->forgetGuards();
        $this->getJson("/api/v1/events/{$this->event->id}/predictions/count")->assertOk()->assertJsonPath('data.count', 1);
    });
});
