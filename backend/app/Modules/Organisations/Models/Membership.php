<?php

namespace App\Modules\Organisations\Models;

use App\Core\Database\Model;
use App\Models\User;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Which users belong to which organisation. Roles are attached per organisation by the permissions layer (Stage 3). */
class Membership extends Model
{
    protected $table = 'organisation_memberships';

    /** Memberships of ONE organisation (the id comes from trusted code: tenant context or an authorised admin route). */
    public function scopeInOrganisation($query, string $organisationId)
    {
        return $query->where($this->getTable().'.organisation_id', $organisationId);
    }

    public function organisation(): BelongsTo
    {
        return $this->belongsTo(Organisation::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
