<?php

namespace App\Modules\Events\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** Same shape as the frontend SportProfile (src/lib/sports). */
final class SportResource extends JsonResource
{
    public static $wrap = 'data';

    public function toArray(Request $request): array
    {
        return [
            'id' => $this->key, 'name' => $this->name, 'icon' => $this->icon, 'category' => $this->category,
            'allowsDraw' => $this->allows_draw, 'scoreLabel' => $this->score_label, 'periodLabel' => $this->period_label,
            'periods' => $this->periods, 'hasOvertime' => $this->has_overtime, 'hasPenalties' => $this->has_penalties,
            'winnerBy' => $this->winner_by, 'standingsPoints' => $this->standings_points, 'tieBreakers' => $this->tie_breakers,
            'eventTypes' => $this->event_types, 'active' => $this->active,
        ];
    }
}
