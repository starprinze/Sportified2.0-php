<?php

namespace App\Modules\Predictions\Models;

use App\Core\Tenancy\TenantModel;

/** Written only by the prediction actions (no mass assignment at all). */
class Prediction extends TenantModel
{
    public const POINTS_CORRECT = 10;

    public const CHOICES = ['team_a', 'team_b', 'draw'];

    protected $table = 'predictions';

    protected $fillable = [];

    protected function casts(): array
    {
        return ['settled_at' => 'datetime', 'points_awarded' => 'integer'];
    }
}
