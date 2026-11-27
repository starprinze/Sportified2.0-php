<?php

namespace App\Modules\Notifications\Models;

use App\Core\Tenancy\TenantModel;
use App\Modules\Events\Models\Event;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** event_id, type and created_by are set by the publish action. */
#[Fillable(['title', 'body'])]
class Announcement extends TenantModel
{
    public const UPDATED_AT = null;

    public const TYPES = ['announcement', 'reminder', 'result'];

    protected $table = 'announcements';

    public function event(): BelongsTo
    {
        return $this->belongsTo(Event::class);
    }
}
