<?php

namespace App\Modules\Matches\Models;

use App\Core\Tenancy\TenantModel;

/** Append-only. Never updated or deleted by application code. */
class ResultRevision extends TenantModel
{
    public const UPDATED_AT = null;

    protected $table = 'match_result_revisions';
}
