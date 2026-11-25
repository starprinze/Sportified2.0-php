<?php

namespace App\Modules\Teams\Models;

use App\Core\Tenancy\TenantModel;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** event_id, event_team_id and player_id are set by the roster action. */
#[Fillable(['jersey_number', 'position', 'is_captain'])]
class RosterEntry extends TenantModel
{
    protected $table = 'roster_entries';

    protected function casts(): array
    {
        return ['is_captain' => 'boolean', 'jersey_number' => 'integer'];
    }

    public function player(): BelongsTo
    {
        return $this->belongsTo(Player::class);
    }

    public function entry(): BelongsTo
    {
        return $this->belongsTo(EventTeam::class, 'event_team_id');
    }
}
