<?php

namespace App\Modules\Admin\Http\Middleware;

use Closure;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Http\Request;

/** Platform (Super Admin) routes. Anyone else gets 403. Runs after auth, so anonymous callers get 401 first. */
final class EnsurePlatformAdmin
{
    public function handle(Request $request, Closure $next)
    {
        $user = $request->user() ?? throw new AuthenticationException;
        abort_unless($user->isPlatformAdmin() && $user->disabled_at === null, 403);

        return $next($request);
    }
}
