<?php

namespace App\Modules\Admin\Http\Controllers;

use App\Core\Audit\AuditLogger;
use App\Http\Controllers\Controller;
use App\Models\User;
use App\Modules\Organisations\Actions\CreateOrganisation;
use App\Modules\Organisations\Actions\ManageMembers;
use App\Modules\Organisations\Http\Requests\ApplicationRequest;
use App\Modules\Organisations\Http\Resources\MemberResource;
use App\Modules\Organisations\Http\Resources\OrganisationResource;
use App\Modules\Organisations\Models\Organisation;
use App\Modules\Permissions\RoleMatrix;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

final class AdminOrganisationController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $q = trim((string) $request->query('q', ''));
        $page = Organisation::withCount('memberships')->when($q !== '', fn ($b) => $b->where('name', 'like', '%'.addcslashes($q, '%_\\').'%'))
            ->orderBy('name')->paginate(min((int) $request->query('per_page', 25), 100));

        return OrganisationResource::collection($page)->response();
    }

    /** Create an organisation directly (no application) and make an existing user its owner. */
    public function store(ApplicationRequest $request, CreateOrganisation $create): JsonResponse
    {
        $request->validate(['owner_email' => ['required', 'email']]);
        $owner = User::where('email', mb_strtolower($request->input('owner_email')))->first()
            ?? throw ValidationException::withMessages(['owner_email' => ['No account with that email address.']]);

        $organisation = $create->handle($request->validated(), $owner, ['created_by_admin' => $request->user()->id]);

        return (new OrganisationResource($organisation))->response()->setStatusCode(201);
    }

    /** Soft delete. Members lose access at once (the tenant check requires an active organisation). */
    public function destroy(Request $request, string $organisation, AuditLogger $audit): Response
    {
        $org = Organisation::findOrFail($organisation);
        $audit->record('organisation.deleted', $org, ['by' => $request->user()->id], $org->id);
        $org->delete();

        return response()->noContent();
    }

    public function addMember(Request $request, string $organisation, ManageMembers $members): JsonResponse
    {
        $data = $request->validate([
            'role' => ['required', 'string', Rule::in(RoleMatrix::ROLES)],
            'email' => ['required_without:user', 'nullable', 'email', 'max:255'],
            'user' => ['required_without:email', 'nullable', 'uuid'],
        ]);
        $org = Organisation::findOrFail($organisation);
        $target = (isset($data['user']) ? User::find($data['user']) : User::where('email', mb_strtolower($data['email']))->first())
            ?? throw ValidationException::withMessages(['email' => ['No account found.']]);

        $membership = $members->add($org->id, $request->user(), $target, $data['role'])->load('user');
        $membership->setAttribute('role', $data['role']);

        return (new MemberResource($membership))->response()->setStatusCode(201);
    }
}
