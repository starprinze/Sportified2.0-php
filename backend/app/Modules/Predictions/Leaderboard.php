<?php

namespace App\Modules\Predictions;

use App\Models\User;
use App\Modules\Events\Models\Event;
use App\Modules\Predictions\Models\PointsLedgerEntry;
use App\Modules\Predictions\Models\Prediction;

/** The per-event leaderboard: the ledger is the source of truth. There is deliberately no all-events leaderboard. */
final class Leaderboard
{
    /** @return list<array{rank:int,user_id:string,username:?string,total_points:int,correct_predictions:int}> */
    public function forEvent(Event $event, int $limit = 100): array
    {
        $totals = PointsLedgerEntry::where('event_id', $event->id)->selectRaw('user_id, SUM(points) as total')->groupBy('user_id')->pluck('total', 'user_id');
        $correct = Prediction::where('event_id', $event->id)->where('points_awarded', '>', 0)->selectRaw('user_id, COUNT(*) as c')->groupBy('user_id')->pluck('c', 'user_id');
        $users = User::whereIn('id', $totals->keys())->get(['id', 'username', 'name'])->keyBy('id');

        $rows = $totals->map(fn ($total, $uid) => [
            'user_id' => (string) $uid,
            // Only a public handle: the username, else the first name. Never the e-mail address.
            'username' => $users[$uid]->username ?? explode(' ', trim((string) ($users[$uid]->name ?? '')))[0] ?: null,
            'total_points' => (int) $total, 'correct_predictions' => (int) ($correct[$uid] ?? 0),
        ])->values()->all();
        usort($rows, fn ($a, $b) => [$b['total_points'], $b['correct_predictions'], (string) $a['username']] <=> [$a['total_points'], $a['correct_predictions'], (string) $b['username']]);

        $rank = 0;
        foreach ($rows as $i => &$r) {
            $same = $i > 0 && $rows[$i - 1]['total_points'] === $r['total_points'] && $rows[$i - 1]['correct_predictions'] === $r['correct_predictions'];
            $rank = $same ? $rank : $i + 1;
            $r['rank'] = $rank;
        }

        return array_slice($rows, 0, $limit);
    }
}
