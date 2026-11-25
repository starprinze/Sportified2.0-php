<?php

namespace App\Modules\Teams\Http\Resources;

use App\Modules\Teams\Models\RosterEntry;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin RosterEntry */
final class RosterResource extends JsonResource
{
    public static $wrap = 'data';

    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id, 'team_id' => $this->event_team_id, 'event_id' => $this->event_id, 'player_id' => $this->player_id,
            'name' => $this->whenLoaded('player', fn () => $this->player->name), 'photo_url' => $this->whenLoaded('player', fn () => $this->player->photo_url),
            'jersey_number' => $this->jersey_number, 'position' => $this->position, 'is_captain' => $this->is_captain,
        ];
    }
}
