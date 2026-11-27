<?php

namespace App\Modules\Notifications\Models;

use App\Core\Database\Model;

class EventFollow extends Model
{
    public const UPDATED_AT = null;

    protected $table = 'event_follows';

    protected $fillable = [];

    /** Idempotent follow. Ids are assigned explicitly (no mass assignment). */
    public static function follow(string $userId, string $eventId): self
    {
        $f = static::where('user_id', $userId)->where('event_id', $eventId)->first();
        if ($f === null) {
            $f = new static;
            $f->user_id = $userId;
            $f->event_id = $eventId;
            $f->save();
        }

        return $f;
    }
}
