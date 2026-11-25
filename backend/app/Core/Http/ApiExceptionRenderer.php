<?php

namespace App\Core\Http;

use App\Core\Tenancy\Exceptions\CrossTenantWrite;
use App\Core\Tenancy\Exceptions\MissingTenantContext;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Session\TokenMismatchException;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Throwable;

/**
 * One error shape for the whole API: {"message": string, "code": string, "errors"?: {field: [messages]}}.
 * The React app maps it to ApiError (src/api/http/client.ts). Never leaks exception details outside debug mode.
 */
final class ApiExceptionRenderer
{
    public static function register(Exceptions $exceptions): void
    {
        $exceptions->shouldRenderJsonWhen(fn (Request $request, Throwable $e) => $request->is('api/*') || $request->expectsJson());

        $exceptions->render(function (Throwable $e, Request $request) {
            if (! ($request->is('api/*') || $request->expectsJson())) {
                return null;
            }

            return self::respond($e);
        });
    }

    public static function respond(Throwable $e): JsonResponse
    {
        $headers = [];

        [$status, $code, $message, $errors] = match (true) {
            $e instanceof ApiProblem => [$e->status, $e->errorCode, $e->getMessage(), null],
            $e instanceof ValidationException => [422, 'validation_failed', $e->getMessage(), $e->errors()],
            $e instanceof AuthenticationException => [401, 'unauthenticated', 'Unauthenticated.', null],
            $e instanceof AuthorizationException => [403, 'forbidden', 'You do not have permission to do that.', null],
            $e instanceof ModelNotFoundException, $e instanceof NotFoundHttpException => [404, 'not_found', 'Not found.', null],
            $e instanceof TokenMismatchException => [419, 'csrf_mismatch', 'Your session expired. Please try again.', null],
            $e instanceof MissingTenantContext, $e instanceof CrossTenantWrite => [500, 'tenant_violation', 'Server error.', null],
            $e instanceof HttpExceptionInterface => [
                $e->getStatusCode(),
                match ($e->getStatusCode()) {
                    403 => 'forbidden', 404 => 'not_found', 405 => 'method_not_allowed', 429 => 'too_many_requests',
                    default => 'http_'.$e->getStatusCode(),
                },
                self::httpMessage($e->getStatusCode(), $e->getMessage()),
                null,
            ],
            default => [500, 'server_error', 'Server error.', null],
        };

        if ($e instanceof HttpExceptionInterface) {
            $headers = $e->getHeaders();
        }

        $body = ['message' => $message, 'code' => $code];
        if ($e instanceof ApiProblem && $e->meta !== []) {
            $body['meta'] = $e->meta;
        }
        if ($errors !== null) {
            $body['errors'] = $errors;
        }
        if (config('app.debug') && $status >= 500) {
            $body['debug'] = ['exception' => $e::class, 'detail' => $e->getMessage()];
        }

        return response()->json($body, $status, $headers);
    }

    private static function httpMessage(int $status, string $given): string
    {
        return match ($status) {
            403 => 'You do not have permission to do that.',
            404 => 'Not found.',
            405 => 'Method not allowed.',
            429 => 'Too many requests. Please slow down.',
            default => $status >= 500 ? 'Server error.' : ($given !== '' ? $given : 'Request failed.'),
        };
    }
}
