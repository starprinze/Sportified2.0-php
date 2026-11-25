<?php

namespace App\Modules\Events;

use App\Modules\Events\Models\Sport;

final class SportsRegistry
{
    /** Create or restore the built-in sports (idempotent). Sports added by admins are left alone. */
    public static function sync(): void
    {
        foreach (SportProfiles::defaults() as $p) {
            $sport = Sport::find($p['id']) ?? new Sport;
            $sport->key = $p['id'];
            $sport->fill([
                'name' => $p['name'], 'icon' => $p['icon'], 'category' => $p['category'], 'allows_draw' => $p['allowsDraw'],
                'score_label' => $p['scoreLabel'], 'period_label' => $p['periodLabel'], 'periods' => $p['periods'],
                'has_overtime' => $p['hasOvertime'], 'has_penalties' => $p['hasPenalties'], 'winner_by' => $p['winnerBy'],
                'standings_points' => $p['standingsPoints'], 'tie_breakers' => $p['tieBreakers'], 'event_types' => $p['eventTypes'],
            ]);
            $sport->save();
        }
    }
}
