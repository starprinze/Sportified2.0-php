<?php

namespace App\Modules\Auth\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Auth\Http\Requests\LoginRequest;
use App\Modules\Auth\Http\Resources\UserResource;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\ValidationException;

final class LoginController extends Controller
{
    public function __invoke(LoginRequest $request): JsonResponse
    {
        abort_unless($request->hasSession(), 400, 'Requests must come from the registered frontend.');

        $ok = Auth::guard('web')->attempt([
            'email' => $request->validated('email'),
            'password' => $request->validated('password'),
            // Disabled accounts fail exactly like a wrong password, so the response never reveals the account state.
            fn (Builder $query) => $query->whereNull('disabled_at'),
        ]);

        if (! $ok) {
            throw ValidationException::withMessages(['email' => ['These credentials do not match our records.']]);
        }

        $request->session()->regenerate(); // new session id on privilege change (prevents session fixation)

        $user = Auth::guard('web')->user();
        $user->last_login_at = now();
        $user->save();

        return (new UserResource($user))->response()->setStatusCode(200);
    }
}
