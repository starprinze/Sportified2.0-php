<?php

namespace App\Modules\Notifications\Models;

use App\Core\Database\Model;

class NotificationPreference extends Model
{
    protected $table = 'notification_preferences';

    protected $fillable = [];

    protected function casts(): array
    {
        return ['in_app' => 'boolean', 'email' => 'boolean', 'muted_types' => 'array'];
    }
}
