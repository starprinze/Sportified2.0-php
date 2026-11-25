<?php

namespace App\Modules\Organisations\Http\Controllers;

use App\Core\Audit\AuditLogger;
use App\Core\Tenancy\TenantContext;
use App\Http\Controllers\Controller;
use App\Modules\Organisations\Http\Requests\UpdateOrganisationRequest;
use App\Modules\Organisations\Http\Resources\OrganisationResource;
use App\Modules\Organisations\Models\Organisation;
use App\Modules\Permissions\RoleMatrix;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Gate;

/** The current organisation (from the verified tenant context, never from the URL). */
final class OrganisationController extends Controller
{
    public function show(TenantContext $tenant): JsonResponse
    {
        return (new OrganisationResource(Organisation::findOrFail($tenant->requireId())))->response()->setStatusCode(200);
    }

    public function update(UpdateOrganisationRequest $request, TenantContext $tenant, AuditLogger $audit): JsonResponse
    {
        Gate::authorize(RoleMatrix::ORG_SETTINGS);

        $organisation = Organisation::findOrFail($tenant->requireId());
        $organisation->update($request->validated());
        $audit->record('organisation.updated', $organisation, ['fields' => array_keys($request->validated())]);

        return (new OrganisationResource($organisation))->response()->setStatusCode(200);
    }
}
