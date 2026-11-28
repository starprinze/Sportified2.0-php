<?php

namespace App\Modules\Predictions\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Events\Queries\EventDirectory;
use App\Modules\Predictions\Actions\SavePrediction;
use App\Modules\Predictions\Models\Prediction;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Str;

/** A signed-in user's own predictions. Only visible events are reachable; nothing here trusts a client-supplied user id. */
final class PredictionController extends Controller
{
    public function __construct(private readonly SavePrediction $predictions) {}

    private function dto(?Prediction $p): array
    {
        return ['data' => $p ? ['match_id' => $p->match_id, 'choice' => $p->choice, 'result' => $p->result, 'points' => $p->points_awarded] : null];
    }

    public function show(Request $request, string $match): JsonResponse
    {
        return response()->json($this->dto($this->predictions->find($request->user(), $match)));
    }

    public function save(Request $request, string $match): JsonResponse
    {
        $d = $request->validate(['choice' => ['required', 'in:team_a,team_b,draw']]);

        return response()->json($this->dto($this->predictions->save($request->user(), $match, $d['choice'])));
    }

    public function clear(Request $request, string $match): Response
    {
        $this->predictions->clear($request->user(), $match);

        return response()->noContent();
    }

    /** The caller's predictions in one event, with their results. */
    public function mine(Request $request, string $event, EventDirectory $events): JsonResponse
    {
        $found = Str::isUuid($event) ? $events->publicFind($event) : null;
        abort_if($found === null, 404);
        $uid = $request->user()->id;

        return response()->json(['data' => $events->asTenant($found, fn () => Prediction::where('event_id', $found->id)->where('user_id', $uid)->get()
            ->map(fn ($p) => ['match_id' => $p->match_id, 'choice' => $p->choice, 'result' => $p->result, 'points' => $p->points_awarded])->all())]);
    }

    /** How many predictions an event has, in total and per match (public: only numbers). */
    public function count(string $event, EventDirectory $events): JsonResponse
    {
        $found = Str::isUuid($event) ? $events->publicFind($event) : null;
        abort_if($found === null, 404);

        return response()->json(['data' => $events->asTenant($found, fn () => [
            'count' => Prediction::where('event_id', $found->id)->count(),
            'per_match' => Prediction::where('event_id', $found->id)->selectRaw('match_id, COUNT(*) as c')->groupBy('match_id')->pluck('c', 'match_id')->map(fn ($c) => (int) $c)->all(),
        ])]);
    }
}
