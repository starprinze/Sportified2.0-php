<?php

namespace App\Modules\Organisations\Models;

use App\Core\Database\Model;
use App\Models\User;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Which users belong to which organisation. Roles are attached per organisation by the permissions layer (Stage 3). */
class Membership extends Model
{
    protected $table = 'organisation_memberships';

    public function organisation(): BelongsTo
    {
        return $this->belongsTo(Organisation::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
