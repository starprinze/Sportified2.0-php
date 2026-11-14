<?php

namespace App\Core\Tenancy;

use App\Core\Tenancy\Exceptions\CrossTenantWrite;
use App\Core\Tenancy\Exceptions\MissingTenantContext;
use App\Modules\Organisations\Models\Organisation;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Marks a model as owned by one organisation.
 *  - every query is scoped to the current organisation (fail closed without one)
 *  - organisation_id is stamped from the tenant context on create and can never be mass-assigned or changed
 */
trait BelongsToOrganisation
{
    public static function bootBelongsToOrganisation(): void
    {
        static::addGlobalScope(new OrganisationScope);

        static::creating(function (Model $model) {
            $context = app(TenantContext::class);

            if ($context->isBypassed()) {
                if (empty($model->getAttribute('organisation_id'))) {
                    throw MissingTenantContext::for($model::class.' (explicit organisation_id required while tenancy is bypassed)');
                }

                return;
            }

            $current = $context->requireId($model::class);
            $given = $model->getAttribute('organisation_id');

            if ($given !== null && $given !== $current) {
                throw new CrossTenantWrite($model::class.' cannot be created in another organisation.');
            }

            $model->setAttribute('organisation_id', $current);
        });

        static::updating(function (Model $model) {
            if ($model->isDirty('organisation_id')) {
                throw new CrossTenantWrite($model::class.' cannot be moved to another organisation.');
            }
        });
    }

    /**
     * organisation_id is set by the tenant context, never by request input: it is not mass-assignable.
     * Deliberate unguarded writes (factories, seeders, forceFill) are still allowed, and are then validated against the
     * tenant context by the `creating`/`updating` hooks above.
     */
    public function isFillable($key): bool
    {
        if ($key === 'organisation_id' && ! static::isUnguarded()) {
            return false;
        }

        return parent::isFillable($key);
    }

    public function organisation(): BelongsTo
    {
        return $this->belongsTo(Organisation::class);
    }
}
