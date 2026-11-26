<?php

namespace App\Modules\Matches\Actions;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiProblem;
use App\Modules\Events\Models\Event;
use App\Modules\Matches\Models\GameMatch;
use App\Modules\Teams\Models\EventTeam;
use Illuminate\Support\Facades\DB;

/**
 * Builds the schedule for an event's active entries. Supported formats: single_elim, round_robin, league (double round robin)
 * and custom (nothing generated: organisers add fixtures by hand). Other formats are refused, not faked.
 * Regeneration is blocked as soon as any match was played, started or locked: results are never wiped.
 */
final class GenerateFixtures
{
    public const SUPPORTED = ['single_elim', 'round_robin', 'league', 'custom'];

    public function __construct(private readonly AuditLogger $audit) {}

    /** @return int number of matches created */
    public function handle(Event $event, ?string $format = null, bool $shuffle = true): int
    {
        $format ??= $event->format;
        if (! in_array($format, self::SUPPORTED, true)) {
            throw new ApiProblem(422, 'format_not_supported', "Automatic fixtures for '{$format}' are not available. Use single_elim, round_robin, league or custom.");
        }
        if (in_array($event->status, ['completed', 'archived'], true)) {
            throw new ApiProblem(422, 'event_closed', 'Fixtures cannot be generated for a completed or archived event.');
        }

        return DB::transaction(function () use ($event, $format, $shuffle) {
            $existing = GameMatch::where('event_id', $event->id)->lockForUpdate()->get();
            if ($existing->contains(fn (GameMatch $m) => $m->status !== GameMatch::UPCOMING || $m->locked)) {
                throw new ApiProblem(422, 'fixtures_in_progress', 'Some matches are live, finished or locked. Regeneration would destroy results, so it is blocked.');
            }
            $existing->each->delete();

            $ids = EventTeam::where('event_id', $event->id)->where('status', 'active')->pluck('id')->all();
            if ($format !== 'custom' && count($ids) < 2) {
                throw new ApiProblem(422, 'not_enough_teams', 'At least two active teams are needed.');
            }
            if ($shuffle) {
                shuffle($ids);
            }
            $count = match ($format) {
                'single_elim' => $this->singleElimination($event, $ids),
                'round_robin' => $this->roundRobin($event, $ids, 1),
                'league' => $this->roundRobin($event, $ids, 2),
                'custom' => 0,
            };
            $this->audit->record('fixtures.generated', null, ['event_id' => $event->id, 'format' => $format, 'matches' => $count]);

            return $count;
        });
    }

    private function make(Event $event, string $bracket, int $round, int $no, ?string $a, ?string $b): GameMatch
    {
        $m = new GameMatch;
        $m->event_id = $event->id;
        $m->bracket = $bracket;
        $m->round = $round;
        $m->match_number = $no;
        $m->entry_a_id = $a;
        $m->entry_b_id = $b;
        $m->status = GameMatch::UPCOMING;
        $m->save();

        return $m;
    }

    private function singleElimination(Event $event, array $ids): int
    {
        $size = 1;
        while ($size < count($ids)) {
            $size *= 2;
        }
        // Byes go to different first-round matches (one lone team each) so no fixture is ever empty.
        $byes = $size - count($ids);
        $slots = [];
        foreach (array_splice($ids, 0, $byes) as $lone) {
            array_push($slots, $lone, null);
        }
        array_push($slots, ...$ids);
        $rounds = (int) log($size, 2);
        $created = 0;
        $byRound = [];

        for ($r = 1; $r <= $rounds; $r++) {
            for ($i = 0; $i < $size / (2 ** $r); $i++) {
                $a = $r === 1 ? $slots[$i * 2] : null;
                $b = $r === 1 ? $slots[$i * 2 + 1] : null;
                $byRound[$r][$i] = $this->make($event, 'main', $r, $i + 1, $a, $b);
                $created++;
            }
        }
        foreach ($byRound as $r => $matches) {
            if ($r === $rounds) {
                continue;
            }
            foreach ($matches as $i => $m) {
                $m->next_match_id = $byRound[$r + 1][intdiv($i, 2)]->id;
                $m->next_slot = $i % 2 === 0 ? 'a' : 'b';
                $m->save();
            }
        }
        // First-round byes: the lone team advances immediately and the empty fixture is cancelled (not played).
        foreach ($byRound[1] as $m) {
            if (($m->entry_a_id === null) !== ($m->entry_b_id === null) && $m->next_match_id) {
                $team = $m->entry_a_id ?? $m->entry_b_id;
                $next = GameMatch::findOrFail($m->next_match_id);
                $next->{$m->next_slot === 'a' ? 'entry_a_id' : 'entry_b_id'} = $team;
                $next->save();
                $m->status = GameMatch::CANCELLED;
                $m->cancel_reason = 'bye';
                $m->winner_entry_id = $team;
                $m->save();
            }
        }

        return $created;
    }

    /** Circle method. Odd team counts get a rest slot. */
    private function roundRobin(Event $event, array $ids, int $legs): int
    {
        $teams = $ids;
        if (count($teams) % 2 === 1) {
            $teams[] = null;
        }
        $n = count($teams);
        $created = 0;
        for ($leg = 0; $leg < $legs; $leg++) {
            $local = $teams;
            for ($r = 0; $r < $n - 1; $r++) {
                $no = 1;
                for ($i = 0; $i < $n / 2; $i++) {
                    $a = $local[$i];
                    $b = $local[$n - 1 - $i];
                    if ($a === null || $b === null) {
                        continue;
                    }
                    [$home, $away] = $leg === 1 ? [$b, $a] : [$a, $b];
                    $this->make($event, 'main', $leg * ($n - 1) + $r + 1, $no++, $home, $away);
                    $created++;
                }
                $local = [$local[0], $local[$n - 1], ...array_slice($local, 1, $n - 2)];
            }
        }

        return $created;
    }
}
