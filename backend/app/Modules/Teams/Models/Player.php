<?php

namespace App\Modules\Teams\Models;

use App\Core\Tenancy\TenantModel;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\SoftDeletes;

#[Fillable(['name', 'photo_url'])]
class Player extends TenantModel
{
    use SoftDeletes;

    protected $table = 'players';
}
