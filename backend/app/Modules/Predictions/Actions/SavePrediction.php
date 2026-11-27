<?php

namespace App\Modules\Predictions\Actions;

use App\Core\Http\ApiProblem;
use App\Core\Tenancy\TenantContext;
use App\Models\User;
use App\Modules\Matches\Models\GameMatch;
use App\Modules\Matches\Queries\PublicMatches;
use App\Modules\Notifications\Models\EventFollow;
use App\Modules\Predictions\Models\Prediction;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;

/**
 * Make, change or withdraw a pick. Runs inside the match's organisation (found through the public directory, so only
 * visible events are reachable), locks the match row so a pick can never slip in while the match is being started, and relies on
 * the unique (match, user) key so two simultaneous requests still leave exactly one prediction.
 */
final class SavePrediction
{
    public function __construct(private readonly PublicMatches $matches, private readonly TenantContext $tenant) {}

    public function save(User $user, string $matchId, string $choice): Prediction
    {
        $visible = $this->matches->findVisible($matchId) ?? throw new ApiProblem(404, 'not_found', 'Match not found.');

        return $this->tenant->runAs($visible->getAttribute('organisation_id'), function () use ($user, $matchId, $choice) {
            for ($attempt = 0; $attempt < 2; $attempt++) {
                try {
                    return DB::transaction(function () use ($user, $matchId, $choice) {
                        $m = GameMatch::whereKey($matchId)->lockForUpdate()->firstOrFail();
                        PredictionWindow::assertOpen($m);
                        $p = Prediction::where('match_id', $m->id)->where('user_id', $user->id)->lockForUpdate()->first() ?? new Prediction;
                        $p->event_id = $m->event_id;
                        $p->match_id = $m->id;
                        $p->user_id = $user->id;
                        $p->choice = $choice;
                        $p->save();
                        EventFollow::follow($user->id, $m->event_id); // predicting follows the event

                        return $p;
                    });
                } catch (QueryException $e) {
                    if ($attempt === 1 || ! str_contains($e->getMessage(), 'predictions_match_id_user_id_unique')) {
                        throw $e;
                    }
                    // A simultaneous request created it first: retry as an update.
                }
            }
            throw new \LogicException('unreachable');
        });
    }

    public function find(User $user, string $matchId): ?Prediction
    {
        $visible = $this->matches->findVisible($matchId) ?? throw new ApiProblem(404, 'not_found', 'Match not found.');

        return $this->tenant->runAs($visible->getAttribute('organisation_id'), fn () => Prediction::where('match_id', $matchId)->where('user_id', $user->id)->first());
    }

    public function clear(User $user, string $matchId): void
    {
        $visible = $this->matches->findVisible($matchId) ?? throw new ApiProblem(404, 'not_found', 'Match not found.');
        $this->tenant->runAs($visible->getAttribute('organisation_id'), function () use ($user, $matchId) {
            DB::transaction(function () use ($user, $matchId) {
                $m = GameMatch::whereKey($matchId)->lockForUpdate()->firstOrFail();
                PredictionWindow::assertOpen($m);
                Prediction::where('match_id', $m->id)->where('user_id', $user->id)->delete();
            });
        });
    }
}
