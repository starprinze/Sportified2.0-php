<?php

namespace App\Modules\Events\Http\Resources;

use App\Modules\Events\Models\Event;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** What a visitor may see. An explicit allow-list: adding a column to events never exposes it here by accident. */
/** @mixin Event */
final class PublicEventResource extends JsonResource
{
    public static $wrap = 'data';

    public const FIELDS = ['id', 'name', 'slug', 'description', 'sport', 'start_date', 'end_date', 'status', 'format', 'organisation', 'teams_count'];

    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id, 'name' => $this->name, 'slug' => $this->slug, 'description' => $this->description,
            'sport' => $this->sport_key, 'start_date' => $this->start_date?->toDateString(), 'end_date' => $this->end_date?->toDateString(),
            'status' => $this->status, 'format' => $this->format,
            'organisation' => $this->whenLoaded('organisation', fn () => ['name' => $this->organisation->name, 'slug' => $this->organisation->slug]),
            // Set by the directory from active event entries; 0 when not computed.
            'teams_count' => (int) ($this->resource->getAttribute('teams_count') ?? 0),
        ];
    }
}
