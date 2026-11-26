<?php

namespace App\Modules\Predictions\Models;

use App\Core\Tenancy\TenantModel;

/** Append-only: application code only ever inserts. */
class PointsLedgerEntry extends TenantModel
{
    public const UPDATED_AT = null;

    protected $table = 'points_ledger';

    protected $fillable = [];
}
