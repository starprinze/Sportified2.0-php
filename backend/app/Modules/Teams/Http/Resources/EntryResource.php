<?php

namespace App\Modules\Teams\Http\Resources;

use App\Modules\Teams\Models\EventTeam;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** Management view of an event entry (organisation members). */
/** @mixin EventTeam */
final class EntryResource extends JsonResource
{
    public static $wrap = 'data';

    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id, 'event_id' => $this->event_id, 'team_id' => $this->team_id, 'name' => $this->name,
            'captain' => $this->captain, 'department' => $this->whenLoaded('team', fn () => $this->team->department),
            'logo_url' => $this->whenLoaded('team', fn () => $this->team->logo_url),
            'roster_notes' => $this->roster_notes, 'seed' => $this->seed, 'status' => $this->status,
            'roster_count' => $this->whenCounted('roster'),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
