<?php

namespace App\Core\Database;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model as EloquentModel;

/**
 * Base class for every Sportified model: UUID primary keys (v7 for new rows, any valid UUID accepted so ids from a
 * recovered Supabase export can be imported unchanged).
 */
abstract class Model extends EloquentModel
{
    use HasUuids;
}
