<?php

namespace App\Modules\Matches\Http\Controllers;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiProblem;
use App\Http\Controllers\Controller;
use App\Modules\Events\Models\Event;
use App\Modules\Matches\Actions\GenerateFixtures;
use App\Modules\Matches\Actions\MatchLifecycle;
use App\Modules\Matches\Http\Resources\MatchResource;
use App\Modules\Matches\Models\GameMatch;
use App\Modules\Permissions\RoleMatrix;
use App\Modules\Teams\Models\EventTeam;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;

/** Fixtures and matches of the current organisation. Members read; fixtures.manage arranges; matches.score runs the match. */
final class MatchController extends Controller
{
    public function __construct(private readonly MatchLifecycle $lifecycle, private readonly GenerateFixtures $generator, private readonly AuditLogger $audit) {}

    private function ok(GameMatch $m): JsonResponse
    {
        return (new MatchResource($m->load(['entryA', 'entryB'])))->response()->setStatusCode(200);
    }

    public function index(string $event): JsonResponse
    {
        $found = Event::findOrFail($event);

        return MatchResource::collection(GameMatch::where('event_id', $found->id)->with(['entryA', 'entryB'])->orderBy('bracket')->orderBy('round')->orderBy('match_number')->get())->response();
    }

    public function show(string $match): JsonResponse
    {
        return $this->ok(GameMatch::findOrFail($match));
    }

    public function generate(Request $request, string $event): JsonResponse
    {
        Gate::authorize(RoleMatrix::FIXTURES_MANAGE);
        $found = Event::findOrFail($event);
        $data = $request->validate(['format' => ['sometimes', 'string'], 'shuffle' => ['sometimes', 'boolean']]);
        $count = $this->generator->handle($found, $data['format'] ?? null, $data['shuffle'] ?? true);

        return response()->json(['data' => ['matches' => $count]], 200);
    }

    /** A hand-made fixture (custom events, friendlies, extra rounds). */
    public function store(Request $request, string $event): JsonResponse
    {
        Gate::authorize(RoleMatrix::FIXTURES_MANAGE);
        $found = Event::findOrFail($event);
        $d = $request->validate([
            'team_a' => ['required', 'uuid'], 'team_b' => ['required', 'uuid', 'different:team_a'], 'round' => ['sometimes', 'integer', 'min:1', 'max:99'],
            'bracket' => ['sometimes', 'string', 'max:20'], 'scheduled_at' => ['nullable', 'date'], 'venue' => ['nullable', 'string', 'max:120'],
        ]);
        foreach (['team_a', 'team_b'] as $k) {
            if (! EventTeam::where('event_id', $found->id)->where('status', 'active')->whereKey($d[$k])->exists()) {
                throw new ApiProblem(422, 'invalid_team', 'Both teams must be active entries of this event.');
            }
        }
        $round = $d['round'] ?? 1;
        $bracket = $d['bracket'] ?? 'main';
        $m = new GameMatch(['scheduled_at' => $d['scheduled_at'] ?? null, 'venue' => $d['venue'] ?? null]);
        $m->event_id = $found->id;
        $m->bracket = $bracket;
        $m->round = $round;
        $m->match_number = (int) GameMatch::where('event_id', $found->id)->where('bracket', $bracket)->where('round', $round)->max('match_number') + 1;
        $m->entry_a_id = $d['team_a'];
        $m->entry_b_id = $d['team_b'];
        $m->status = GameMatch::UPCOMING;
        $m->save();
        $this->audit->record('match.created', $m);

        return $this->ok($m)->setStatusCode(201);
    }

    public function update(Request $request, string $match): JsonResponse
    {
        Gate::authorize(RoleMatrix::FIXTURES_MANAGE);
        $m = GameMatch::findOrFail($match);
        // A written recap may be added after the match; scheduling data may not change once it is closed.
        if (in_array($m->status, [GameMatch::FINISHED, GameMatch::CANCELLED], true) && $request->hasAny(['scheduled_at', 'venue', 'locked', 'prediction_deadline'])) {
            throw new ApiProblem(422, 'match_closed', 'A finished or cancelled match cannot be rescheduled.');
        }
        $m->update($request->validate([
            'scheduled_at' => ['sometimes', 'nullable', 'date'], 'venue' => ['sometimes', 'nullable', 'string', 'max:120'], 'locked' => ['sometimes', 'boolean'],
            'summary' => ['sometimes', 'nullable', 'string', 'max:5000'], 'prediction_deadline' => ['sometimes', 'nullable', 'date'],
        ]));
        $this->audit->record('match.updated', $m, ['fields' => array_keys($request->all())]);

        return $this->ok($m);
    }

    public function start(string $match): JsonResponse
    {
        Gate::authorize(RoleMatrix::MATCHES_SCORE);

        return $this->ok($this->lifecycle->start($match));
    }

    /** In-play phase (half-time, break...). Cosmetic: it never changes the score or ends the match. */
    public function phase(Request $request, string $match): JsonResponse
    {
        Gate::authorize(RoleMatrix::MATCHES_SCORE);
        $d = $request->validate(['phase' => ['required', 'in:live,halftime,break,extra_time,penalties']]);

        return $this->ok($this->lifecycle->setPhase($match, $d['phase']));
    }

    public function score(Request $request, string $match): JsonResponse
    {
        Gate::authorize(RoleMatrix::MATCHES_SCORE);
        $d = $request->validate(['score_a' => ['required', 'integer', 'min:0', 'max:9999'], 'score_b' => ['required', 'integer', 'min:0', 'max:9999']]);

        return $this->ok($this->lifecycle->updateScore($match, $d['score_a'], $d['score_b']));
    }

    public function finish(Request $request, string $match): JsonResponse
    {
        Gate::authorize(RoleMatrix::MATCHES_SCORE);
        $d = $request->validate(['winner' => ['nullable', 'uuid']]);

        return $this->ok($this->lifecycle->finish($match, $d['winner'] ?? null));
    }

    public function correct(Request $request, string $match): JsonResponse
    {
        Gate::authorize(RoleMatrix::FIXTURES_MANAGE);
        $d = $request->validate([
            'score_a' => ['required', 'integer', 'min:0', 'max:9999'], 'score_b' => ['required', 'integer', 'min:0', 'max:9999'],
            'winner' => ['nullable', 'uuid'], 'reason' => ['required', 'string', 'min:3', 'max:255'],
        ]);

        return $this->ok($this->lifecycle->correct($match, $d['score_a'], $d['score_b'], $d['winner'] ?? null, $d['reason']));
    }

    public function cancel(Request $request, string $match): JsonResponse
    {
        Gate::authorize(RoleMatrix::FIXTURES_MANAGE);
        $d = $request->validate(['reason' => ['required', 'string', 'min:3', 'max:255']]);

        return $this->ok($this->lifecycle->cancel($match, $d['reason']));
    }

    public function revisions(string $match): JsonResponse
    {
        $m = GameMatch::findOrFail($match);

        return response()->json(['data' => $m->revisions()->orderBy('version')->get()->map(fn ($r) => [
            'version' => $r->version, 'score_a' => $r->score_a, 'score_b' => $r->score_b, 'outcome' => $r->outcome, 'reason' => $r->reason, 'created_at' => $r->created_at?->toIso8601String(),
        ])]);
    }

    public function destroy(string $match): Response
    {
        Gate::authorize(RoleMatrix::FIXTURES_MANAGE);
        $m = GameMatch::findOrFail($match);
        if ($m->status !== GameMatch::UPCOMING) {
            throw new ApiProblem(422, 'match_closed', 'Only an upcoming match can be deleted. Cancel it to keep the record.');
        }
        $this->audit->record('match.deleted', $m);
        $m->delete();

        return response()->noContent();
    }
}
