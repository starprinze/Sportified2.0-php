<?php

namespace App\Modules\Media\Models;

use App\Core\Tenancy\TenantModel;
use App\Modules\Events\Models\Event;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Written only through StreamController (it derives event_id from the match and validates the YouTube id). */
class LiveStream extends TenantModel
{
    public const STATUSES = ['scheduled', 'live', 'offline', 'ended'];

    protected $table = 'live_streams';

    protected $fillable = [];

    /** Microsecond precision: `updated_at` is the optimistic-concurrency token. */
    protected $dateFormat = 'Y-m-d H:i:s.u';

    protected function casts(): array
    {
        return ['is_enabled' => 'boolean'];
    }

    /** Exact string handed to clients; they send it back as the optimistic-concurrency token. */
    public function token(): string
    {
        return $this->updated_at->format('Y-m-d\TH:i:s.u\Z');
    }

    public function event(): BelongsTo
    {
        return $this->belongsTo(Event::class);
    }
}
