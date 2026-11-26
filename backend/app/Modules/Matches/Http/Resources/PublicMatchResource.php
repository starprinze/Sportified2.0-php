<?php

namespace App\Modules\Matches\Http\Resources;

use App\Modules\Matches\Models\GameMatch;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** What a visitor may see of a match: explicit allow-list. */
/** @mixin GameMatch */
class PublicMatchResource extends JsonResource
{
    public static $wrap = 'data';

    public const FIELDS = ['id', 'event_id', 'bracket', 'round', 'match_number', 'team_a', 'team_b', 'score_a', 'score_b', 'status',
        'outcome', 'winner_id', 'scheduled_at', 'venue', 'finished_at', 'cancel_reason', 'phase', 'summary', 'prediction_deadline'];

    public function toArray(Request $request): array
    {
        $team = fn ($rel, $id) => $this->relationLoaded($rel) && $this->{$rel} ? ['id' => $this->{$rel}->id, 'name' => $this->{$rel}->name] : ($id ? ['id' => $id, 'name' => null] : null);

        return [
            'id' => $this->id, 'event_id' => $this->event_id, 'bracket' => $this->bracket, 'round' => $this->round, 'match_number' => $this->match_number,
            'team_a' => $team('entryA', $this->entry_a_id), 'team_b' => $team('entryB', $this->entry_b_id),
            'score_a' => $this->score_a, 'score_b' => $this->score_b, 'status' => $this->status, 'outcome' => $this->outcome,
            'winner_id' => $this->winner_entry_id, 'scheduled_at' => $this->scheduled_at?->toIso8601String(), 'venue' => $this->venue,
            'finished_at' => $this->finished_at?->toIso8601String(), 'cancel_reason' => $this->cancel_reason,
            'phase' => $this->phase, 'summary' => $this->summary, 'prediction_deadline' => $this->prediction_deadline?->toIso8601String(),
        ];
    }
}
