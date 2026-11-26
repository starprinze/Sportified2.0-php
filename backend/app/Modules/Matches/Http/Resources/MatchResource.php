<?php

namespace App\Modules\Matches\Http\Resources;

use Illuminate\Http\Request;

/** Management view: the public fields plus scheduling controls. */
final class MatchResource extends PublicMatchResource
{
    public function toArray(Request $request): array
    {
        return parent::toArray($request) + [
            'locked' => $this->locked, 'next_match_id' => $this->next_match_id, 'result_version' => $this->result_version,
            'started_at' => $this->started_at?->toIso8601String(),
        ];
    }
}
