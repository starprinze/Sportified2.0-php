<?php

namespace App\Modules\Events\Models;

use App\Core\Database\Model;
use Illuminate\Database\Eloquent\Attributes\Fillable;

/** Global sport definition (scoring and standings rules). Edited only by platform admins. */
#[Fillable(['name', 'icon', 'category', 'allows_draw', 'score_label', 'period_label', 'periods', 'has_overtime', 'has_penalties',
    'winner_by', 'standings_points', 'tie_breakers', 'event_types', 'active'])]
class Sport extends Model
{
    protected $table = 'sports';

    protected $primaryKey = 'key';

    public $incrementing = false;

    protected $keyType = 'string';

    protected function casts(): array
    {
        return [
            'allows_draw' => 'boolean', 'has_overtime' => 'boolean', 'has_penalties' => 'boolean', 'active' => 'boolean',
            'standings_points' => 'array', 'tie_breakers' => 'array', 'event_types' => 'array',
        ];
    }
}
