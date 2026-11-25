<?php

namespace App\Modules\Teams\Models;

use App\Core\Tenancy\TenantModel;
use App\Modules\Events\Models\Event;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** event_id, team_id and status are set by the registration action, never mass-assigned. */
#[Fillable(['name', 'captain', 'roster_notes', 'seed'])]
class EventTeam extends TenantModel
{
    protected $table = 'event_teams';

    public function team(): BelongsTo
    {
        return $this->belongsTo(Team::class);
    }

    public function event(): BelongsTo
    {
        return $this->belongsTo(Event::class);
    }

    public function roster(): HasMany
    {
        return $this->hasMany(RosterEntry::class);
    }
}
