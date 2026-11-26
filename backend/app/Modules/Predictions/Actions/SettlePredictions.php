<?php

namespace App\Modules\Predictions\Actions;

use App\Core\Audit\AuditLogger;
use App\Modules\Matches\Models\GameMatch;
use App\Modules\Predictions\Models\PointsLedgerEntry;
use App\Modules\Predictions\Models\Prediction;
use Illuminate\Support\Facades\DB;

/**
 * Awards (+10 correct, 0 incorrect) for a match's current result, and reverses a previous award when the result was corrected.
 *
 * Idempotent and race-safe: each prediction row is locked while settled; the target points are compared with what the
 * prediction already holds, and the ledger has a unique (prediction, result_version, kind) key, so running it twice, or
 * from two workers at once, can never award twice. Ledger rows are only ever inserted.
 */
final class SettlePredictions
{
    public function __construct(private readonly AuditLogger $audit) {}

    /** @return int number of ledger rows written */
    public function handle(string $matchId): int
    {
        $written = 0;
        $match = GameMatch::findOrFail($matchId);
        if ($match->status !== GameMatch::FINISHED || $match->outcome === null) {
            return 0;
        }

        Prediction::where('match_id', $match->id)->orderBy('id')->pluck('id')->each(function (string $id) use ($match, &$written) {
            DB::transaction(function () use ($id, $match, &$written) {
                $p = Prediction::whereKey($id)->lockForUpdate()->first();
                $correct = $p->choice === $match->outcome;
                $target = $correct ? Prediction::POINTS_CORRECT : 0;
                $held = (int) $p->points_awarded;

                if ($held !== $target) {
                    if ($held !== 0) {
                        $this->row($p, $match, 'reversal', -$held, 'result corrected');
                        $written++;
                    }
                    if ($target !== 0) {
                        $this->row($p, $match, 'award', $target, 'correct prediction');
                        $written++;
                    }
                }
                $p->points_awarded = $target;
                $p->result = $correct ? 'correct' : 'incorrect';
                $p->settled_at = now();
                $p->save();
            });
        });
        if ($written > 0) {
            $this->audit->record('predictions.settled', $match, ['ledger_rows' => $written, 'version' => $match->result_version]);
        }

        return $written;
    }

    private function row(Prediction $p, GameMatch $m, string $kind, int $points, string $reason): void
    {
        $e = new PointsLedgerEntry;
        $e->event_id = $m->event_id;
        $e->match_id = $m->id;
        $e->prediction_id = $p->id;
        $e->user_id = $p->user_id;
        $e->kind = $kind;
        $e->points = $points;
        $e->result_version = $m->result_version;
        $e->reason = $reason;
        $e->save();
    }
}
