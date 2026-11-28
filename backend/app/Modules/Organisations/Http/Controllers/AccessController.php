<?php

namespace App\Modules\Organisations\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Organisations\Models\Membership;
use App\Modules\Permissions\OrganisationRoles;
use App\Modules\Permissions\RoleMatrix;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** What the signed-in user may manage. Replaces the frontend's several separate role and membership lookups; the server stays the real gate. */
final class AccessController extends Controller
{
    public function __invoke(Request $request, OrganisationRoles $roles): JsonResponse
    {
        $user = $request->user();

        $memberships = Membership::with('organisation')->where('user_id', $user->id)->where('status', 'active')
            ->whereHas('organisation', fn ($q) => $q->where('status', 'active'))->orderBy('created_at')->get();

        return response()->json(['data' => [
            'is_platform_admin' => $user->isPlatformAdmin(),
            'memberships' => $memberships->map(function (Membership $m) use ($roles, $user) {
                $role = $roles->roleOf($user, $m->organisation->id);

                return [
                    'organisation' => ['id' => $m->organisation->id, 'name' => $m->organisation->name, 'slug' => $m->organisation->slug],
                    'role' => $role,
                    'permissions' => $role ? RoleMatrix::matrix()[$role] : [],
                ];
            })->values(),
        ]]);
    }
}
