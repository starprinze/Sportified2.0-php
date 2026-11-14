<?php

namespace Tests\Support;

use App\Core\Tenancy\TenantModel;
use Illuminate\Database\Eloquent\Attributes\Fillable;

#[Fillable(['label', 'event_id'])]
class CanaryMatch extends TenantModel
{
    protected $table = 'canary_matches';
}
