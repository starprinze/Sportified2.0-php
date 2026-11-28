<?php

use Illuminate\Routing\Route as LaravelRoute;
use Illuminate\Support\Facades\Route;

/**
 * Every API route is authenticated unless it is on this list. A new public route must be added here on purpose, so it
 * cannot appear by accident.
 */
const PUBLIC_API_ROUTES = [
    'api/v1/health',
    'api/v1/canary-boom',                     // test-only route (tests/Support) that proves errors never leak
    'api/v1/settings/public',                 // non-secret, is_public rows only
    'api/v1/sports',                          // public registry
    'api/v1/events',                          // public directory: published, listed events only
    'api/v1/events/{event}',                  // public event page: published (public or link-only) events only
    'api/v1/events/{event}/standings',        // public standings of one visible event
    'api/v1/events/{event}/leaderboard',      // public per-event leaderboard (handles only)
    'api/v1/events/{event}/predictions/count', // public count of predictions in an event
    'api/v1/events/{event}/media',            // public gallery of a visible event
    'api/v1/media/counts',                    // public counts (visible events only)
    'api/v1/matches/{match}/commentary',      // public commentary of a visible match
    'api/v1/matches/{match}/reactions',       // public reactions (GET and rate-limited POST)
    'api/v1/events/{event}/streams',          // enabled streams of a visible event
    'api/v1/streams',                         // enabled streams by match id (visible events only)
    'api/v1/matches',                         // public match directory (visible events only)
    'api/v1/events/{event}/matches',          // public matches of one visible event
    'api/v1/teams/{entry}',                   // public team page: only entries of visible events
    'api/v1/events/{event}/teams',            // public teams and rosters of one visible event (allow-listed resource)
    'api/v1/events/{event}/teams/{entry}',    // one public team page
    'api/v1/auth/register',
    'api/v1/auth/login',
    'api/v1/auth/forgot-password',
    'api/v1/auth/reset-password',
    'api/v1/auth/email/verify/{id}/{hash}',   // authorised by a signed URL and the hash
];

it('has no unauthenticated API route outside the public allow-list', function () {
    $open = collect(Route::getRoutes()->getRoutes())
        ->filter(fn (LaravelRoute $r) => str_starts_with($r->uri(), 'api/v1/'))
        ->reject(fn (LaravelRoute $r) => collect($r->gatherMiddleware())->contains(fn ($m) => is_string($m) && str_starts_with($m, 'auth')))
        ->reject(fn (LaravelRoute $r) => in_array($r->uri(), PUBLIC_API_ROUTES, true))
        ->map(fn (LaravelRoute $r) => $r->uri())->values()->all();

    expect($open)->toBe([]);
});

it('throttles every public write endpoint', function () {
    $unthrottled = collect(Route::getRoutes()->getRoutes())
        ->filter(fn (LaravelRoute $r) => in_array($r->uri(), PUBLIC_API_ROUTES, true) && ! in_array($r->uri(), ['api/v1/health', 'api/v1/canary-boom'], true))
        ->reject(fn (LaravelRoute $r) => collect($r->gatherMiddleware())->contains(fn ($m) => is_string($m) && str_starts_with($m, 'throttle:')))
        ->map(fn (LaravelRoute $r) => $r->uri())->values()->all();

    expect($unthrottled)->toBe([]);
});

it('serves the Sanctum CSRF cookie route', function () {
    expect(collect(Route::getRoutes()->getRoutes())->contains(fn ($r) => $r->uri() === 'sanctum/csrf-cookie'))->toBeTrue();
});
