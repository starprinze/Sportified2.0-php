<?php

namespace App\Modules\Standings;

use App\Modules\Events\Models\Event;
use App\Modules\Events\Models\Sport;
use App\Modules\Matches\Models\GameMatch;
use App\Modules\Teams\Models\EventTeam;

/**
 * Standings are a pure function of an event's finished matches and its sport's rules, so a correction is reflected the next
 * time they are read: there is no stored table to drift out of date. Snapshots (StandingSnapshot) keep the history.
 *
 * Order: points, then the sport's tie-breakers in order (diff, pointsFor, wins, headToHead), then team name. Rows that are
 * still level after every tie-breaker share a rank (`tied: true`).
 */
final class StandingsCalculator
{
    /** @return list<array<string, mixed>> */
    public function forEvent(Event $event): array
    {
        $sport = Sport::find($event->sport_key);
        $pts = $sport?->standings_points ?? ['win' => 3, 'draw' => 1, 'loss' => 0];
        $breakers = $sport?->tie_breakers ?? ['diff', 'pointsFor', 'wins'];
        $allowsDraw = (bool) ($sport?->allows_draw);

        $rows = [];
        foreach (EventTeam::where('event_id', $event->id)->get(['id', 'name', 'status']) as $e) {
            $rows[$e->id] = ['team_id' => $e->id, 'name' => $e->name, 'withdrawn' => $e->status === 'withdrawn', 'played' => 0, 'wins' => 0, 'draws' => 0,
                'losses' => 0, 'points_for' => 0, 'points_against' => 0, 'diff' => 0, 'points' => 0];
        }
        $finished = GameMatch::where('event_id', $event->id)->where('status', GameMatch::FINISHED)->whereNotNull('entry_a_id')->whereNotNull('entry_b_id')->get();
        $h2h = []; // [teamId][opponentId] => points taken from their meetings

        foreach ($finished as $m) {
            $a = $m->entry_a_id;
            $b = $m->entry_b_id;
            if (! isset($rows[$a], $rows[$b])) {
                continue;
            }
            $rows[$a]['played']++;
            $rows[$b]['played']++;
            $rows[$a]['points_for'] += $m->score_a;
            $rows[$a]['points_against'] += $m->score_b;
            $rows[$b]['points_for'] += $m->score_b;
            $rows[$b]['points_against'] += $m->score_a;
            [$pa, $pb] = match ($m->outcome) {
                'team_a' => [$pts['win'], $pts['loss']], 'team_b' => [$pts['loss'], $pts['win']],
                default => $allowsDraw ? [$pts['draw'], $pts['draw']] : [0, 0],
            };
            match ($m->outcome) {
                'team_a' => [$rows[$a]['wins']++, $rows[$b]['losses']++],
                'team_b' => [$rows[$b]['wins']++, $rows[$a]['losses']++],
                default => [$rows[$a]['draws']++, $rows[$b]['draws']++],
            };
            $rows[$a]['points'] += $pa;
            $rows[$b]['points'] += $pb;
            $h2h[$a][$b] = ($h2h[$a][$b] ?? 0) + $pa;
            $h2h[$b][$a] = ($h2h[$b][$a] ?? 0) + $pb;
        }
        foreach ($rows as &$r) {
            $r['diff'] = $r['points_for'] - $r['points_against'];
        }
        unset($r);

        $key = fn (array $r, string $k) => match ($k) {
            'diff' => $r['diff'], 'pointsFor' => $r['points_for'], 'wins' => $r['wins'], default => 0,
        };
        $list = array_values($rows);
        usort($list, function ($x, $y) use ($breakers, $key) {
            if ($y['points'] !== $x['points']) {
                return $y['points'] <=> $x['points'];
            }
            foreach ($breakers as $k) {
                if ($k !== 'headToHead' && $key($y, $k) !== $key($x, $k)) {
                    return $key($y, $k) <=> $key($x, $k);
                }
            }

            return 0;
        });

        // Head-to-head: re-order each group still level on points + the other breakers, by points from their mutual meetings.
        if (in_array('headToHead', $breakers, true)) {
            $list = $this->applyHeadToHead($list, $h2h, $breakers, $key);
        }

        return $this->rank($list, $breakers, $key, $h2h);
    }

    private function applyHeadToHead(array $list, array $h2h, array $breakers, \Closure $key): array
    {
        $out = [];
        $i = 0;
        while ($i < count($list)) {
            $j = $i + 1;
            while ($j < count($list) && $this->level($list[$i], $list[$j], $breakers, $key)) {
                $j++;
            }
            $group = array_slice($list, $i, $j - $i);
            if (count($group) > 1) {
                $ids = array_column($group, 'team_id');
                $score = fn (array $r) => array_sum(array_map(fn ($o) => $h2h[$r['team_id']][$o] ?? 0, array_diff($ids, [$r['team_id']])));
                usort($group, fn ($x, $y) => $score($y) <=> $score($x));
            }
            array_push($out, ...$group);
            $i = $j;
        }

        return $out;
    }

    private function level(array $x, array $y, array $breakers, \Closure $key): bool
    {
        if ($x['points'] !== $y['points']) {
            return false;
        }
        foreach ($breakers as $k) {
            if ($k !== 'headToHead' && $key($x, $k) !== $key($y, $k)) {
                return false;
            }
        }

        return true;
    }

    private function rank(array $list, array $breakers, \Closure $key, array $h2h): array
    {
        $useH2h = in_array('headToHead', $breakers, true);
        $out = [];
        $rank = 0;
        $i = 0;
        while ($i < count($list)) {
            $j = $i + 1;
            while ($j < count($list) && $this->level($list[$i], $list[$j], $breakers, $key)) {
                $j++;
            }
            $group = array_slice($list, $i, $j - $i);
            $ids = array_column($group, 'team_id');
            // Score within the whole level group (head-to-head only counts meetings between its members).
            $score = fn (array $r) => $useH2h ? array_sum(array_map(fn ($o) => $h2h[$r['team_id']][$o] ?? 0, array_diff($ids, [$r['team_id']]))) : 0;
            foreach ($group as $k => $r) {
                $same = $k > 0 && $score($group[$k - 1]) === $score($r);
                if (! $same) {
                    $rank = $i + $k + 1;
                } else {
                    $out[count($out) - 1]['tied'] = true;
                }
                $out[] = $r + ['rank' => $rank, 'tied' => $same];
            }
            $i = $j;
        }
        // Rows sharing a rank are listed by name so the order is deterministic.
        usort($out, fn ($x, $y) => [$x['rank'], $x['name']] <=> [$y['rank'], $y['name']]);

        return array_values($out);
    }
}
