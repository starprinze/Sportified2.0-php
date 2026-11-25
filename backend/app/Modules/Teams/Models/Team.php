<?php

namespace App\Modules\Teams\Models;

use App\Core\Tenancy\TenantModel;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\SoftDeletes;

#[Fillable(['name', 'short_name', 'department', 'logo_url'])]
class Team extends TenantModel
{
    use SoftDeletes;

    protected $table = 'teams';
}
