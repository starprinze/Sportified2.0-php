<?php

namespace App\Modules\Engagement\Models;

use App\Core\Tenancy\TenantModel;
use Illuminate\Database\Eloquent\Attributes\Fillable;

#[Fillable(['body', 'minute'])]
class Commentary extends TenantModel
{
    public const UPDATED_AT = null;

    public const TYPES = ['goal', 'point', 'set', 'quarter', 'period', 'card', 'foul', 'timeout', 'substitution', 'possession', 'penalty', 'ace', 'note'];

    protected $table = 'match_commentary';
}
