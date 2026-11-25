<?php

namespace App\Modules\Events\Http\Resources;

use App\Modules\Events\Models\Event;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** The organisation-side view of an event (drafts included). The public view is PublicEventResource. */
/** @mixin Event */
final class EventResource extends JsonResource
{
    public static $wrap = 'data';

    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id, 'name' => $this->name, 'slug' => $this->slug, 'description' => $this->description,
            'sport' => $this->sport_key, 'start_date' => $this->start_date?->toDateString(), 'end_date' => $this->end_date?->toDateString(),
            'status' => $this->status, 'format' => $this->format, 'visibility' => $this->visibility,
            'published_at' => $this->published_at?->toIso8601String(),
            'competition_id' => $this->competition_id, 'season_id' => $this->season_id,
            'organisation' => $this->whenLoaded('organisation', fn () => ['id' => $this->organisation->id, 'name' => $this->organisation->name]),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
