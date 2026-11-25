<?php

namespace App\Modules\Events\Models;

use App\Core\Tenancy\TenantModel;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\SoftDeletes;

#[Fillable(['name', 'starts_on', 'ends_on'])]
class Season extends TenantModel
{
    use SoftDeletes;

    protected $table = 'seasons';

    protected function casts(): array
    {
        return ['starts_on' => 'date:Y-m-d', 'ends_on' => 'date:Y-m-d'];
    }
}
