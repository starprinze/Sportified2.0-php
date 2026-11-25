<?php

namespace App\Modules\Organisations\Http\Controllers;

use App\Core\Tenancy\TenantContext;
use App\Http\Controllers\Controller;
use App\Models\User;
use App\Modules\Organisations\Actions\ManageMembers;
use App\Modules\Organisations\Http\Requests\MemberRoleRequest;
use App\Modules\Organisations\Http\Resources\MemberResource;
use App\Modules\Organisations\Models\Membership;
use App\Modules\Permissions\OrganisationRoles;
use App\Modules\Permissions\RoleMatrix;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

final class MemberController extends Controller
{
    public function __construct(
        private readonly TenantContext $tenant,
        private readonly ManageMembers $members,
        private readonly OrganisationRoles $roles,
    ) {}

    public function index(): AnonymousResourceCollection
    {
        Gate::authorize(RoleMatrix::MEMBERS_MANAGE);

        $memberships = Membership::with('user')->inOrganisation($this->tenant->requireId())->orderBy('created_at')->get();

        return MemberResource::collection($this->withRoles($memberships));
    }

    public function store(MemberRoleRequest $request): JsonResponse
    {
        Gate::authorize(RoleMatrix::MEMBERS_MANAGE);

        $target = User::where('email', mb_strtolower($request->validated('email')))->first()
            ?? throw ValidationException::withMessages(['email' => ['No account with that email address. Ask them to register first.']]);

        $membership = $this->members->add($this->tenant->requireId(), $request->user(), $target, $request->validated('role'));

        return (new MemberResource($this->withRoles(collect([$membership->load('user')]))->first()))->response()->setStatusCode(201);
    }

    public function update(MemberRoleRequest $request, string $member): JsonResponse
    {
        Gate::authorize(RoleMatrix::MEMBERS_MANAGE);

        $membership = $this->find($member);
        $this->members->changeRole($this->tenant->requireId(), $request->user(), $membership, $request->validated('role'));

        return (new MemberResource($this->withRoles(collect([$membership->refresh()->load('user')]))->first()))->response()->setStatusCode(200);
    }

    public function destroy(Request $request, string $member): Response
    {
        Gate::authorize(RoleMatrix::MEMBERS_MANAGE);

        $this->members->remove($this->tenant->requireId(), $request->user(), $this->find($member));

        return response()->noContent();
    }

    /** Looked up INSIDE the tenant: another organisation's membership id is simply not found. */
    private function find(string $id): Membership
    {
        return Membership::with('user')->inOrganisation($this->tenant->requireId())->whereKey($id)->firstOrFail();
    }

    /** @param Collection<int, Membership> $memberships */
    private function withRoles($memberships)
    {
        $orgId = $this->tenant->requireId();
        foreach ($memberships as $membership) {
            $membership->setAttribute('role', $this->roles->roleOf($membership->user, $orgId));
        }

        return $memberships;
    }
}
