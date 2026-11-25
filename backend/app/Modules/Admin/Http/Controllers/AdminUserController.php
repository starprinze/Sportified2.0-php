<?php

namespace App\Modules\Admin\Http\Controllers;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiProblem;
use App\Http\Controllers\Controller;
use App\Models\User;
use App\Modules\Organisations\Models\Membership;
use App\Modules\Permissions\OrganisationRoles;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Password;
use Illuminate\Validation\Rule;

/** Platform user management. Guard rails: you cannot lock yourself out, and the last Super Admin cannot be removed. */
final class AdminUserController extends Controller
{
    public function __construct(private readonly AuditLogger $audit, private readonly OrganisationRoles $roles) {}

    public function index(Request $request): JsonResponse
    {
        $q = trim((string) $request->query('q', ''));
        $like = '%'.addcslashes($q, '%_\\').'%';
        $page = User::query()->when($q !== '', fn ($b) => $b->where(fn ($w) => $w->where('email', 'like', $like)->orWhere('name', 'like', $like)))
            ->orderBy('created_at', 'desc')->paginate(min((int) $request->query('per_page', 25), 100));

        $memberships = Membership::with('organisation')->whereIn('user_id', $page->pluck('id'))->where('status', 'active')->get()->groupBy('user_id');

        return response()->json([
            'data' => $page->map(fn (User $u) => [
                'id' => $u->id, 'name' => $u->name, 'email' => $u->email, 'username' => $u->username,
                'platform_role' => $u->platform_role, 'disabled' => $u->disabled_at !== null,
                'email_verified' => $u->email_verified_at !== null, 'organisations_count' => ($memberships[$u->id] ?? collect())->count(),
                'memberships' => ($memberships[$u->id] ?? collect())->map(fn (Membership $m) => [
                    'organisation' => ['id' => $m->organisation->id, 'name' => $m->organisation->name],
                    'role' => $this->roles->roleOf($u, $m->organisation->id),
                ])->values(),
                'last_login_at' => $u->last_login_at?->toIso8601String(), 'created_at' => $u->created_at?->toIso8601String(),
            ])->values(),
            'meta' => ['current_page' => $page->currentPage(), 'last_page' => $page->lastPage(), 'total' => $page->total()],
        ]);
    }

    public function setPlatformRole(Request $request, string $user): JsonResponse
    {
        $data = $request->validate(['platform_role' => ['present', 'nullable', Rule::in([User::ROLE_SUPER_ADMIN])]]);
        $target = User::findOrFail($user);

        if ($data['platform_role'] === null) {
            $this->assertNotSelf($request, $target, 'You cannot remove your own Super Admin role.');
            $this->assertNotLastAdmin($target);
        }
        $from = $target->platform_role;
        $target->platform_role = $data['platform_role'];
        $target->save();
        $this->audit->record('platform.role_changed', $target, ['from' => $from, 'to' => $data['platform_role'], 'by' => $request->user()->id]);

        return response()->json(['data' => ['id' => $target->id, 'platform_role' => $target->platform_role]]);
    }

    public function setDisabled(Request $request, string $user): JsonResponse
    {
        $data = $request->validate(['disabled' => ['required', 'boolean']]);
        $target = User::findOrFail($user);

        if ($data['disabled']) {
            $this->assertNotSelf($request, $target, 'You cannot disable your own account.');
            $this->assertNotLastAdmin($target);
        }
        $target->disabled_at = $data['disabled'] ? now() : null;
        $target->save(); // live sessions end on the next request (EnsureAccountActive)
        $target->tokens()->delete();
        $this->audit->record($data['disabled'] ? 'user.disabled' : 'user.enabled', $target, ['by' => $request->user()->id]);

        return response()->json(['data' => ['id' => $target->id, 'disabled' => $target->disabled_at !== null]]);
    }

    public function sendPasswordReset(Request $request, string $user): JsonResponse
    {
        $target = User::findOrFail($user);
        Password::sendResetLink(['email' => $target->email]);
        $this->audit->record('user.password_reset_sent', $target, ['by' => $request->user()->id]);

        return response()->json(['message' => 'A reset link was sent to the user.'], 202);
    }

    public function destroy(Request $request, string $user): Response
    {
        $target = User::findOrFail($user);
        $this->assertNotSelf($request, $target, 'You cannot delete your own account.');
        $this->assertNotLastAdmin($target);

        $this->audit->record('user.deleted', $target, ['email' => $target->email, 'by' => $request->user()->id]);
        $target->tokens()->delete();
        $target->delete(); // soft delete: history (audit, results) keeps its references

        return response()->noContent();
    }

    private function assertNotSelf(Request $request, User $target, string $message): void
    {
        if ($request->user()->is($target)) {
            throw new ApiProblem(422, 'self_action', $message);
        }
    }

    private function assertNotLastAdmin(User $target): void
    {
        if ($target->isPlatformAdmin() && User::where('platform_role', User::ROLE_SUPER_ADMIN)->whereNull('disabled_at')->count() <= 1) {
            throw new ApiProblem(422, 'last_admin', 'The platform must keep at least one active Super Admin.');
        }
    }
}
