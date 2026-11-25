<?php

namespace App\Modules\Teams\Http\Resources;

use App\Modules\Teams\Models\EventTeam;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** What a visitor may see of a team: an explicit allow-list. No internal notes, no player identity ids. */
/** @mixin EventTeam */
final class PublicEntryResource extends JsonResource
{
    public static $wrap = 'data';

    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id, 'event_id' => $this->event_id, 'name' => $this->name, 'captain' => $this->captain,
            'department' => $this->team?->department, 'logo_url' => $this->team?->logo_url, 'seed' => $this->seed, 'status' => $this->status,
            'players' => $this->roster->sortBy('jersey_number')->values()->map(fn ($r) => [
                'id' => $r->id, 'name' => $r->player->name, 'photo_url' => $r->player->photo_url,
                'jersey_number' => $r->jersey_number, 'position' => $r->position, 'is_captain' => $r->is_captain,
            ])->all(),
        ];
    }
}
