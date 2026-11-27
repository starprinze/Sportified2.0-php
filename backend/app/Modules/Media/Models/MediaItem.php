<?php

namespace App\Modules\Media\Models;

use App\Core\Tenancy\TenantModel;
use App\Modules\Events\Models\Event;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Registered only by the media controller after the upload is verified; ids and event are never mass-assigned. */
#[Fillable(['caption'])]
class MediaItem extends TenantModel
{
    public const UPDATED_AT = null;

    protected $table = 'media_items';

    public function event(): BelongsTo
    {
        return $this->belongsTo(Event::class);
    }
}
