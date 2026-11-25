<?php

namespace App\Modules\Settings;

use App\Core\Database\Model;
use Illuminate\Database\Eloquent\Attributes\Fillable;

/** A platform-wide setting. `is_public` rows are readable by anyone (never store secrets in them). */
#[Fillable(['value'])]
class PlatformSetting extends Model
{
    protected $table = 'platform_settings';

    protected $primaryKey = 'key';

    public $incrementing = false;

    protected $keyType = 'string';

    protected $casts = ['is_public' => 'boolean'];

    /** The key is a readable string, not a generated UUID. */
    public function uniqueIds(): array
    {
        return [];
    }

    public static function valueOf(string $key, ?string $default = null): ?string
    {
        return static::query()->whereKey($key)->value('value') ?? $default;
    }
}
