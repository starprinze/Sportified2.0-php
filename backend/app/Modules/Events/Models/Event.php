<?php

namespace App\Modules\Events\Models;

use App\Core\Tenancy\TenantModel;
use Database\Factories\EventFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * One edition / tournament. Status, visibility, slug and published_at change only through EventLifecycle, never through
 * mass assignment.
 */
#[Fillable(['name', 'description', 'sport_key', 'start_date', 'end_date', 'format', 'competition_id', 'season_id'])]
class Event extends TenantModel
{
    use HasFactory, SoftDeletes;

    public const STATUSES = ['upcoming', 'ongoing', 'completed', 'archived'];

    public const VISIBILITIES = ['draft', 'public', 'unlisted'];

    public const FORMATS = ['single_elim', 'double_elim', 'round_robin', 'league', 'group_knockout', 'swiss', 'custom'];

    protected $table = 'events';

    protected static function newFactory(): EventFactory
    {
        return EventFactory::new();
    }

    protected function casts(): array
    {
        return ['start_date' => 'date:Y-m-d', 'end_date' => 'date:Y-m-d', 'published_at' => 'datetime'];
    }

    public function sport(): BelongsTo
    {
        return $this->belongsTo(Sport::class, 'sport_key', 'key');
    }

    public function competition(): BelongsTo
    {
        return $this->belongsTo(Competition::class);
    }

    public function season(): BelongsTo
    {
        return $this->belongsTo(Season::class);
    }

    /** Listed in the public directory (as opposed to draft or link-only). */
    public function isListed(): bool
    {
        return $this->visibility === 'public' && $this->status !== 'archived';
    }
}
