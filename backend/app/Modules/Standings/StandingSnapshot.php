<?php

namespace App\Modules\Standings;

use App\Core\Tenancy\TenantModel;

/** Append-only. */
class StandingSnapshot extends TenantModel
{
    public const UPDATED_AT = null;

    protected $table = 'standing_snapshots';

    protected function casts(): array
    {
        return ['rows' => 'array'];
    }
}
