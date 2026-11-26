<?php

namespace App\Modules\Matches\Actions;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiProblem;
use App\Modules\Events\Models\Event;
use App\Modules\Events\Models\Sport;
use App\Modules\Matches\Events\ResultRecorded;
use App\Modules\Matches\Models\GameMatch;
use App\Modules\Matches\Models\ResultRevision;
use Illuminate\Support\Facades\DB;

/**
 * The only code that changes a match's status, score, outcome or advancement.
 *
 *   upcoming --start--> live --finish--> finished --correct--> finished (new revision)
 *   upcoming|live --cancel--> cancelled
 *
 * Updating a score NEVER finishes a match: finishing is its own explicit action. Every transition runs in a transaction on a
 * row lock, so two organisers (or a double click) cannot both finish it, and a stale call fails with `invalid_transition`.
 */
final class MatchLifecycle
{
    public function __construct(private readonly AuditLogger $audit) {}

    public function start(string $id): GameMatch
    {
        return $this->locked($id, function (GameMatch $m) {
            $this->expect($m, GameMatch::UPCOMING, 'Only an upcoming match can be started.');
            if ($m->entry_a_id === null || $m->entry_b_id === null) {
                throw new ApiProblem(422, 'teams_missing', 'Both teams must be set before the match starts.');
            }
            $m->status = GameMatch::LIVE;
            $m->started_at = now();
            $m->score_a ??= 0;
            $m->score_b ??= 0;
            $m->save();
            $this->audit->record('match.started', $m);

            return $m;
        });
    }

    public function setPhase(string $id, string $phase): GameMatch
    {
        return $this->locked($id, function (GameMatch $m) use ($phase) {
            $this->expect($m, GameMatch::LIVE, 'The phase can only be changed while the match is live.');
            $m->phase = $phase === 'live' ? null : $phase;
            $m->save();

            return $m;
        });
    }

    /** Live score entry. Does not change status. */
    public function updateScore(string $id, int $a, int $b): GameMatch
    {
        return $this->locked($id, function (GameMatch $m) use ($a, $b) {
            $this->expect($m, GameMatch::LIVE, 'Scores can only be changed while the match is live. Use a result correction after it has finished.');
            $m->score_a = $a;
            $m->score_b = $b;
            $m->save();

            return $m;
        });
    }

    /** @param ?string $winner entry id; only used to break a tie in a knockout or a sport without draws (e.g. penalties) */
    public function finish(string $id, ?string $winner = null): GameMatch
    {
        $match = $this->locked($id, function (GameMatch $m) use ($winner) {
            $this->expect($m, GameMatch::LIVE, 'Only a live match can be finished.');
            $this->settle($m, $winner);
            $m->status = GameMatch::FINISHED;
            $m->finished_at = now();
            $m->result_version = 1;
            $m->save();
            $this->revision($m, null);
            $this->advance($m);
            $this->audit->record('match.finished', $m, ['score' => [$m->score_a, $m->score_b], 'outcome' => $m->outcome]);

            return $m;
        });
        event(new ResultRecorded($match, false));

        return $match;
    }

    /** Fix a finished result. History is kept as a new revision; downstream effects are re-applied or refused. */
    public function correct(string $id, int $a, int $b, ?string $winner, string $reason): GameMatch
    {
        $previous = null;
        $match = $this->locked($id, function (GameMatch $m) use ($a, $b, $winner, $reason, &$previous) {
            $this->expect($m, GameMatch::FINISHED, 'Only a finished match can be corrected.');
            $previous = $m->result_version;
            $oldWinner = $m->winner_entry_id;
            $m->score_a = $a;
            $m->score_b = $b;
            $this->settle($m, $winner);
            if ($m->next_match_id && $m->winner_entry_id !== $oldWinner) {
                $next = GameMatch::lockForUpdate()->findOrFail($m->next_match_id);
                if ($next->status !== GameMatch::UPCOMING) {
                    throw new ApiProblem(422, 'downstream_started', 'The next round has already started, so the winner cannot change. Correct the later match first.');
                }
            }
            $m->result_version = $previous + 1;
            $m->save();
            $this->revision($m, $reason);
            $this->advance($m, true);
            $this->audit->record('match.corrected', $m, ['score' => [$a, $b], 'outcome' => $m->outcome, 'version' => $m->result_version, 'reason' => $reason]);

            return $m;
        });
        event(new ResultRecorded($match, true, $previous));

        return $match;
    }

    public function cancel(string $id, string $reason): GameMatch
    {
        return $this->locked($id, function (GameMatch $m) use ($reason) {
            if (! in_array($m->status, [GameMatch::UPCOMING, GameMatch::LIVE], true)) {
                throw new ApiProblem(422, 'invalid_transition', 'Only an upcoming or live match can be cancelled. A finished result is corrected, not cancelled.');
            }
            $m->status = GameMatch::CANCELLED;
            $m->cancel_reason = $reason;
            $m->save();
            $this->audit->record('match.cancelled', $m, ['reason' => $reason]);

            return $m;
        });
    }

    // ------------------------------------------------------------------------------------------------------------

    private function locked(string $id, \Closure $work): GameMatch
    {
        return DB::transaction(fn () => $work(GameMatch::whereKey($id)->lockForUpdate()->firstOrFail()));
    }

    private function expect(GameMatch $m, string $status, string $message): void
    {
        if ($m->status !== $status) {
            throw new ApiProblem(422, 'invalid_transition', $message);
        }
    }

    /** Derive outcome and winner from the scores and the sport's rules. */
    private function settle(GameMatch $m, ?string $winner): void
    {
        if ($m->score_a === null || $m->score_b === null) {
            throw new ApiProblem(422, 'score_missing', 'Enter the score before finishing the match.');
        }
        $sport = Sport::find(Event::findOrFail($m->event_id)->sport_key);
        $drawsAllowed = (bool) ($sport?->allows_draw) && $m->next_match_id === null;
        $lowerWins = $sport?->winner_by === 'lower'; // timed or stroke sports: the smaller number wins

        if ($m->score_a !== $m->score_b) {
            $aWins = $lowerWins ? $m->score_a < $m->score_b : $m->score_a > $m->score_b;
            $m->outcome = $aWins ? 'team_a' : 'team_b';
        } elseif ($drawsAllowed && $winner === null) {
            $m->outcome = 'draw';
        } elseif ($winner !== null && in_array($winner, [$m->entry_a_id, $m->entry_b_id], true)) {
            $m->outcome = $winner === $m->entry_a_id ? 'team_a' : 'team_b'; // decided by penalties / tie-break
        } else {
            throw new ApiProblem(422, 'tie_needs_winner', 'This match cannot end level. Choose the winning team (for example after penalties).');
        }
        $m->winner_entry_id = match ($m->outcome) {
            'team_a' => $m->entry_a_id, 'team_b' => $m->entry_b_id, default => null
        };
    }

    private function revision(GameMatch $m, ?string $reason): void
    {
        $r = new ResultRevision;
        $r->match_id = $m->id;
        $r->version = $m->result_version;
        $r->score_a = $m->score_a;
        $r->score_b = $m->score_b;
        $r->outcome = $m->outcome;
        $r->winner_entry_id = $m->winner_entry_id;
        $r->reason = $reason;
        $r->actor_id = auth()->id();
        $r->save();
    }

    /** Put the winner in the next knockout slot. */
    private function advance(GameMatch $m, bool $replace = false): void
    {
        if ($m->next_match_id === null || $m->winner_entry_id === null) {
            return;
        }
        $next = GameMatch::lockForUpdate()->findOrFail($m->next_match_id);
        $next->{$m->next_slot === 'a' ? 'entry_a_id' : 'entry_b_id'} = $m->winner_entry_id;
        $next->save();
    }
}
