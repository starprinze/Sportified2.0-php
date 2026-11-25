<?php

namespace App\Modules\Events\Models;

use App\Core\Tenancy\TenantModel;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\SoftDeletes;

/** A repeatable competition identity (e.g. "Inter-faculty Football"); each edition is an Event. */
#[Fillable(['name', 'description', 'sport_key'])]
class Competition extends TenantModel
{
    use SoftDeletes;

    protected $table = 'competitions';
}
