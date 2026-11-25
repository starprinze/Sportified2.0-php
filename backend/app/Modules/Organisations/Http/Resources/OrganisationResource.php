<?php

namespace App\Modules\Organisations\Http\Resources;

use App\Modules\Organisations\Models\Organisation;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin Organisation */
final class OrganisationResource extends JsonResource
{
    public static $wrap = 'data';

    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id, 'name' => $this->name, 'slug' => $this->slug, 'type' => $this->type, 'country' => $this->country,
            'description' => $this->description, 'status' => $this->status, 'plan_key' => $this->plan_key,
            'owner_id' => $this->owner_id, 'created_at' => $this->created_at?->toIso8601String(),
            'members_count' => $this->whenCounted('memberships'),
        ];
    }
}
