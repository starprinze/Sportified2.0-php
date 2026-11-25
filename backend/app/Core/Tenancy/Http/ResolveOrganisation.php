<?php

namespace App\Core\Tenancy\Http;

use App\Core\Audit\AuditLogger;
use App\Core\Tenancy\Contracts\MembershipResolver;
use App\Core\Tenancy\TenantContext;
use App\Modules\Organisations\Models\Organisation;
use Closure;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Spatie\Permission\PermissionRegistrar;
use Symfony\Component\HttpFoundation\Response;

/**
 * Middleware alias `tenant`. Turns the `{organisation}` route segment into a TRUSTED tenant context.
 *
 * The id in the URL is only a selector: it is honoured only if the authenticated user is an active member of that
 * organisation, or is a platform admin (in which case the request is flagged and audited in terminate()).
 * Anything else answers 404, so the existence of other organisations is never revealed.
 */
final class ResolveOrganisation
{
    public function __construct(
        private readonly TenantContext $tenant,
        private readonly MembershipResolver $memberships,
    ) {}

    public function handle(Request $request, Closure $next): Response
    {
        $this->tenant->clear(); // never inherit a previous request's context

        $user = $request->user() ?? throw new AuthenticationException;
        $organisationId = (string) $request->route('organisation');

        abort_unless(Str::isUuid($organisationId), 404);

        if ($user->isPlatformAdmin()) {
            abort_unless(Organisation::query()->whereKey($organisationId)->exists(), 404);
            $this->tenant->set($organisationId, platformAccess: true);
        } elseif ($this->memberships->isActiveMember($user, $organisationId)) {
            $this->tenant->set($organisationId);
        } else {
            abort(404);
        }

        // Spatie evaluates roles for exactly this organisation (a user may hold different roles in different ones).
        app(PermissionRegistrar::class)->setPermissionsTeamId($organisationId);
        $user->unsetRelation('roles')->unsetRelation('permissions'); // never reuse roles loaded for another organisation

        $request->attributes->set('organisation_id', $organisationId);

        // The URL segment has served its purpose. Removing it means handlers can never read the untrusted id (they use
        // TenantContext) and that route parameters passed to them are only the resources they actually bind.
        $request->route()?->forgetParameter('organisation');

        return $next($request);
    }

    public function terminate(Request $request, Response $response): void
    {
        if ($this->tenant->platformAccess()) {
            app(AuditLogger::class)->record('platform_access', null, [
                'method' => $request->method(),
                'route' => $request->route()?->getName() ?? $request->path(),
                'status' => $response->getStatusCode(),
            ], $this->tenant->id());
        }

        $this->tenant->clear();
        app(PermissionRegistrar::class)->setPermissionsTeamId(null);
    }
}
