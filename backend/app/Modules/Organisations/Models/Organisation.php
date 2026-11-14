<?php

namespace App\Modules\Organisations\Models;

use App\Core\Database\Model;
use Database\Factories\OrganisationFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

/** The tenant. Not itself tenant-scoped; status, plan_key and owner_id are set only by dedicated actions. */
#[Fillable(['name', 'slug', 'type', 'country', 'description'])]
class Organisation extends Model
{
    use HasFactory, SoftDeletes;

    protected $table = 'organisations';

    protected static function newFactory(): OrganisationFactory
    {
        return OrganisationFactory::new();
    }

    public function memberships(): HasMany
    {
        return $this->hasMany(Membership::class);
    }
}
