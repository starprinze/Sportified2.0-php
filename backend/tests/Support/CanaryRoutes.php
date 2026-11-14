<?php

namespace Tests\Support;

use App\Core\Tenancy\TenantContext;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use Illuminate\Validation\Rule;

/**
 * Canary endpoints that behave like real tenant-scoped endpoints will: authenticated, `tenant` middleware, route-model
 * binding inside the tenant scope, validated (never mass-assigned) input, and a client-supplied parent id.
 */
final class CanaryRoutes
{
    public static function register(): void
    {
        if (Route::has('canary.events.index')) {
            return;
        }

        Route::middleware(['api', 'auth:sanctum', 'tenant'])
            ->prefix('api/v1/organisations/{organisation}')
            ->group(function () {
                Route::get('canary-events', fn () => response()->json(['data' => CanaryEvent::query()->orderBy('name')->get(['id', 'name'])]))
                    ->name('canary.events.index');

                Route::post('canary-events', function (Request $request) {
                    $data = $request->validate(['name' => ['required', 'string', 'max:100']]);

                    return response()->json(['data' => CanaryEvent::create($data)], 201);
                })->name('canary.events.store');

                Route::get('canary-events/{canaryEvent}', fn (CanaryEvent $canaryEvent) => response()->json(['data' => $canaryEvent]))
                    ->name('canary.events.show');

                Route::get('canary-events/{canaryEvent}/matches/{canaryMatch}', fn (CanaryEvent $canaryEvent, CanaryMatch $canaryMatch) => response()->json(['data' => $canaryMatch]))
                    ->name('canary.matches.show');

                Route::post('canary-matches', function (Request $request) {
                    $tenantId = app(TenantContext::class)->requireId();
                    $data = $request->validate([
                        'label' => ['required', 'string', 'max:100'],
                        // The parent id comes from the client: it must exist INSIDE this organisation.
                        'event_id' => ['required', Rule::exists('canary_events', 'id')->where('organisation_id', $tenantId)],
                    ]);

                    return response()->json(['data' => CanaryMatch::create($data)], 201);
                })->name('canary.matches.store');
            });

        Route::middleware(['api'])->get('api/v1/canary-boom', fn () => throw new \RuntimeException('secret internal detail'))->name('canary.boom');
    }
}
