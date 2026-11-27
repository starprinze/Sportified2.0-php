<?php

namespace App\Modules\Notifications\Models;

use App\Core\Database\Model;

class AnnouncementRead extends Model
{
    public const UPDATED_AT = null;

    public const CREATED_AT = null;

    protected $table = 'announcement_reads';

    protected $fillable = [];
}
