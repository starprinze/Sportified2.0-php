<?php

namespace App\Modules\Engagement\Models;

use App\Core\Tenancy\TenantModel;

class Reaction extends TenantModel
{
    public const UPDATED_AT = null;

    public const EMOJIS = ['🔥', '👏', '😱', '💪', '⚽'];

    protected $table = 'match_reactions';
}
