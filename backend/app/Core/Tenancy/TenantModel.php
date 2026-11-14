<?php

namespace App\Core\Tenancy;

use App\Core\Database\Model;

/** Base class for every organisation-owned model. */
abstract class TenantModel extends Model
{
    use BelongsToOrganisation;
}
