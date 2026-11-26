<?php

namespace App\Modules\Matches\Models;

use App\Core\Tenancy\TenantModel;
use App\Modules\Events\Models\Event;
use App\Modules\Teams\Models\EventTeam;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * One fixture. Scores, status, outcome and advancement are changed only by the match actions; the fillable list is the
 * organiser-editable scheduling data.
 */
#[Fillable(['scheduled_at', 'venue', 'locked', 'summary', 'prediction_deadline'])]
class GameMatch extends TenantModel
{
    public const UPCOMING = 'upcoming';

    public const LIVE = 'live';

    public const FINISHED = 'finished';

    public const CANCELLED = 'cancelled';

    protected $table = 'matches';

    protected function casts(): array
    {
        return ['scheduled_at' => 'datetime', 'prediction_deadline' => 'datetime', 'started_at' => 'datetime', 'finished_at' => 'datetime', 'locked' => 'boolean',
            'score_a' => 'integer', 'score_b' => 'integer', 'result_version' => 'integer'];
    }

    public function event(): BelongsTo
    {
        return $this->belongsTo(Event::class);
    }

    public function entryA(): BelongsTo
    {
        return $this->belongsTo(EventTeam::class, 'entry_a_id');
    }

    public function entryB(): BelongsTo
    {
        return $this->belongsTo(EventTeam::class, 'entry_b_id');
    }

    public function revisions(): HasMany
    {
        return $this->hasMany(ResultRevision::class, 'match_id');
    }
}
