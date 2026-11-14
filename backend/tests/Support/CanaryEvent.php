<?php

namespace Tests\Support;

use App\Core\Tenancy\TenantModel;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['name'])]
class CanaryEvent extends TenantModel
{
    protected $table = 'canary_events';

    public function matches(): HasMany
    {
        return $this->hasMany(CanaryMatch::class, 'event_id');
    }
}
