<?php

namespace App\Modules\Predictions\Actions;

use App\Core\Http\ApiProblem;
use App\Modules\Matches\Models\GameMatch;

/** Predictions are open only before the match starts: status upcoming, both teams known, and before kick-off / the cut-off. */
final class PredictionWindow
{
    public static function assertOpen(GameMatch $m): void
    {
        $now = now();
        $closed = $m->status !== GameMatch::UPCOMING
            || $m->entry_a_id === null || $m->entry_b_id === null
            || ($m->scheduled_at !== null && $now->greaterThanOrEqualTo($m->scheduled_at))
            || ($m->prediction_deadline !== null && $now->greaterThanOrEqualTo($m->prediction_deadline));
        if ($closed) {
            throw new ApiProblem(422, 'predictions_closed', 'Predictions for this match are closed.');
        }
    }
}
