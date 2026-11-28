<?php

use App\Core\Http\ApiExceptionRenderer;
use App\Core\Http\AssignRequestId;
use App\Core\Http\SecurityHeaders;
use App\Core\Tenancy\Http\ResolveOrganisation;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Routing\Middleware\SubstituteBindings;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        apiPrefix: 'api/v1',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        // Sanctum SPA (cookie + CSRF) authentication for the React app.
        $middleware->statefulApi();
        $middleware->api(prepend: [AssignRequestId::class, SecurityHeaders::class]);

        // `tenant` turns the {organisation} route segment into a verified tenant context. It MUST run before route-model
        // binding so that bound models are looked up inside the tenant scope.
        $middleware->alias(['tenant' => ResolveOrganisation::class]);
        $middleware->prependToPriorityList(before: SubstituteBindings::class, prepend: ResolveOrganisation::class);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        ApiExceptionRenderer::register($exceptions);
    })->create();
