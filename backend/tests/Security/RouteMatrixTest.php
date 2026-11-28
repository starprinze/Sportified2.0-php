<?php

use App\Core\Audit\AuditLog;
use App\Core\Tenancy\Exceptions\MissingTenantContext;
use App\Models\User;
use App\Modules\Engagement\Models\Commentary;
use App\Modules\Events\Models\Competition;
use App\Modules\Events\Models\Season;
use App\Modules\Matches\Models\GameMatch;
use App\Modules\Media\Models\LiveStream;
use App\Modules\Media\Models\MediaItem;
use App\Modules\Notifications\Models\Announcement;
use App\Modules\Organisations\Models\Membership;
use App\Modules\Teams\Models\EventTeam;
use App\Modules\Teams\Models\Player;
use App\Modules\Teams\Models\RosterEntry;
use App\Modules\Teams\Models\Team;
use Database\Factories\EventFactory;
use Illuminate\Routing\Route as LaravelRoute;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\Support\CanaryEvent;
use Tests\Support\CanaryMatch;

/**
 * THE cross-tenant security harness. It discovers every route that carries the `tenant` middleware and attacks each one.
 * A route parameter without a registered fixture FAILS the test, so a new endpoint cannot ship without being attacked here.
 */
function tenantRoutes(): array
{
    return collect(Route::getRoutes()->getRoutes())
        ->filter(fn (LaravelRoute $r) => in_array('tenant', $r->gatherMiddleware(), true))
        ->values()->all();
}

function routeMethods(LaravelRoute $route): array
{
    return array_values(array_diff($route->methods(), ['HEAD', 'OPTIONS']));
}

function routeParams(LaravelRoute $route): array
{
    preg_match_all('/\{(\w+)\??\}/', $route->uri(), $m);

    return $m[1];
}

function routeUrl(LaravelRoute $route, array $params): string
{
    return '/'.preg_replace_callback('/\{(\w+)\??\}/', function ($m) use ($route, $params) {
        return $params[$m[1]] ?? throw new RuntimeException("No fixture registered for route parameter {{$m[1]}} on [{$route->getName()}]. Add it to the route-matrix fixtures so this endpoint is attacked too.");
    }, $route->uri());
}

/** Valid payloads per route name. Ids that point at other rows are filled from the fixtures passed in. */
function payloadFor(LaravelRoute $route, array $ids): array
{
    return match ($route->getName()) {
        'canary.events.store' => ['name' => 'New'],
        'canary.matches.store' => ['label' => 'L', 'event_id' => $ids['canaryEvent']],
        'organisation.update' => ['name' => 'Renamed '.substr($ids['organisation'], 0, 4)],
        'organisation.members.store' => ['email' => $ids['newMemberEmail'], 'role' => 'viewer'],
        'organisation.members.update' => ['role' => 'referee'],
        'organisation.events.store' => ['name' => 'Autumn Cup', 'sport' => 'football', 'start_date' => '2027-01-01', 'end_date' => '2027-01-09'],
        'organisation.events.update' => ['name' => 'Renamed Cup'],
        'organisation.events.status' => ['status' => 'upcoming'],
        'organisation.events.visibility' => ['visibility' => 'public'],
        'organisation.seasons.store' => ['name' => 'Season X'],
        'organisation.seasons.update' => ['name' => 'Season Y'],
        'organisation.competitions.store' => ['name' => 'Premier', 'sport_key' => 'football'],
        'organisation.competitions.update' => ['name' => 'Premier 2'],
        'organisation.teams.update' => ['name' => 'Renamed Team'],
        'organisation.entries.store' => ['name' => 'Fresh Team '.substr($ids['organisation'], 0, 4)],
        'organisation.entries.update' => ['captain' => 'Cap'],
        'organisation.entries.status' => ['status' => 'active'],
        'organisation.roster.store' => ['name' => 'Fresh Player', 'jersey_number' => 99],
        'organisation.roster.update' => ['position' => 'GK'],
        'organisation.roster.transfer' => ['to' => $ids['toEntry']],
        'organisation.fixtures.generate' => ['format' => 'custom'],
        'organisation.matches.store' => ['team_a' => $ids['entry'], 'team_b' => $ids['toEntry']],
        'organisation.matches.update' => ['venue' => 'Pitch 1'],
        'organisation.announcements.store' => ['type' => 'announcement', 'title' => 'Kick-off moved', 'event_id' => $ids['event']],
        'organisation.media.store' => (function () use ($ids) {
            $pid = "sportified/{$ids['organisation']}/{$ids['event']}/".uniqid();

            return ['kind' => 'image', 'public_id' => $pid, 'url' => "https://res.cloudinary.com/demo/image/upload/{$pid}.jpg"];
        })(),
        'organisation.media.ticket' => ['kind' => 'image'],
        'organisation.media.update' => ['caption' => 'Trophy lift'],
        'organisation.commentary.store' => ['body' => 'Great save', 'event_type' => 'note', 'minute' => 12],
        'organisation.streams.save' => ['url' => 'https://youtu.be/dQw4w9WgXcQ', 'status' => 'scheduled', 'is_enabled' => false],
        'organisation.announcements.clear' => ['confirm' => true],
        'organisation.matches.phase' => ['phase' => 'halftime'],
        'organisation.matches.score' => ['score_a' => 2, 'score_b' => 1],
        'organisation.matches.correct' => ['score_a' => 3, 'score_b' => 1, 'reason' => 'Scorer error'],
        'organisation.matches.cancel' => ['reason' => 'Weather'],
        default => [],
    };
}

/**
 * Routes whose success depends on the row's current state: one fixture row cannot be both finished and cancelled, or
 * regenerated after results exist. For these a business-rule refusal (422 with the given code) also proves the caller
 * got past authentication, tenancy and authorisation. Their real behaviour is covered in the feature tests.
 */
const STATE_DEPENDENT = ['organisation.matches.cancel' => 'invalid_transition', 'organisation.fixtures.generate' => 'fixtures_in_progress', 'organisation.matches.destroy' => 'match_closed', 'organisation.entries.destroy' => 'entry_has_matches'];

function reachedBusinessLogic(LaravelRoute $route, $res): bool
{
    if (in_array($res->status(), [200, 201, 204], true)) {
        return true;
    }

    return $res->status() === 422 && (STATE_DEPENDENT[$route->getName()] ?? null) === $res->json('code');
}

function call($test, string $method, LaravelRoute $route, array $params, array $payload = [])
{
    return $test->json($method, routeUrl($route, $params), $payload);
}

beforeEach(function () {
    config(['services.cloudinary.cloud_name' => 'demo', 'services.cloudinary.api_key' => 'key', 'services.cloudinary.api_secret' => 'secret']);
    $make = function () {
        $org = $this->makeOrganisation();
        $event = $this->tenant()->runAs($org->id, fn () => CanaryEvent::create(['name' => 'E-'.substr($org->id, 0, 4)]));
        $match = $this->tenant()->runAs($org->id, fn () => CanaryMatch::create(['label' => 'M', 'event_id' => $event->id]));
        $staff = $this->memberOf($org, 'active', 'staff');
        $memberId = Membership::where('organisation_id', $org->id)->where('user_id', $staff->id)->value('id');
        $newcomer = User::factory()->create();
        $realEvent = $this->tenant()->runAs($org->id, fn () => EventFactory::new()->inOrganisation($org->id)->create());
        $season = $this->tenant()->runAs($org->id, fn () => tap(new Season(['name' => 'S-'.substr($org->id, 0, 4)]))->save());
        $competition = $this->tenant()->runAs($org->id, function () use ($org) {
            $c = new Competition(['name' => 'C-'.substr($org->id, 0, 4), 'sport_key' => 'football']);
            $c->slug = 'c-'.substr($org->id, 0, 8);
            $c->save();

            return $c;
        });

        // Seeded directly (not through the actions) so fixtures write no audit rows.
        [$entry, $toEntry, $row] = $this->tenant()->runAs($org->id, function () use ($realEvent) {
            $mk = function (string $name) use ($realEvent) {
                $t = new Team(['name' => $name]);
                $t->save();
                $e = new EventTeam(['name' => $name]);
                $e->event_id = $realEvent->id;
                $e->team_id = $t->id;
                $e->status = 'active';
                $e->save();

                return $e;
            };
            $a = $mk('Alpha FC');
            $b = $mk('Beta FC');
            $p = new Player(['name' => 'Seed Player']);
            $p->save();
            $r = new RosterEntry(['jersey_number' => 7]);
            $r->event_id = $realEvent->id;
            $r->event_team_id = $a->id;
            $r->player_id = $p->id;
            $r->save();

            return [$a, $b, $r];
        });

        $announcement = $this->tenant()->runAs($org->id, function () {
            $a = new Announcement(['title' => 'Seed announcement']);
            $a->type = 'announcement';
            $a->save();

            return $a;
        });
        [$media, $stream] = $this->tenant()->runAs($org->id, function () use ($realEvent, $entry, $toEntry) {
            $m = new MediaItem;
            $m->event_id = $realEvent->id;
            $m->public_id = 'sportified/seed/'.uniqid();
            $m->url = 'https://res.cloudinary.com/x/image/upload/seed.jpg';
            $m->save();
            $other = new GameMatch;
            $other->event_id = $realEvent->id;
            $other->entry_a_id = $entry->id;
            $other->entry_b_id = $toEntry->id;
            $other->round = 9;
            $other->save();
            $s = new LiveStream;
            $s->match_id = $other->id;
            $s->event_id = $realEvent->id;
            $s->youtube_video_id = 'dQw4w9WgXcQ';
            $s->youtube_url = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
            $s->save();

            return [$m, $s];
        });
        $fixture = $this->tenant()->runAs($org->id, function () use ($realEvent, $entry, $toEntry) {
            $m = new GameMatch;
            $m->event_id = $realEvent->id;
            $m->entry_a_id = $entry->id;
            $m->entry_b_id = $toEntry->id;
            $m->save();

            return $m;
        });
        $item = $this->tenant()->runAs($org->id, function () use ($fixture) {
            $c = new Commentary(['body' => 'Seed']);
            $c->match_id = $fixture->id;
            $c->event_type = 'note';
            $c->save();

            return $c;
        });

        return ['org' => $org, 'ids' => [
            'match' => $fixture->id, 'announcement' => $announcement->id, 'media' => $media->id, 'stream' => $stream->id, 'item' => $item->id,
            'entry' => $entry->id, 'toEntry' => $toEntry->id, 'row' => $row->id, 'team' => $entry->team_id,
            'organisation' => $org->id, 'canaryEvent' => $event->id, 'canaryMatch' => $match->id,
            'member' => $memberId, 'newMemberEmail' => $newcomer->email,
            'event' => $realEvent->id, 'season' => $season->id, 'competition' => $competition->id,
        ]];
    };
    $this->A = $make();
    $this->B = $make();
    $this->routes = tenantRoutes();
});

it('discovers the canary routes (so the matrix cannot pass vacuously)', function () {
    expect(count($this->routes))->toBeGreaterThanOrEqual(5);
});

it('every route under /organisations/{organisation} is authenticated and tenant-resolved', function () {
    $unprotected = collect(Route::getRoutes()->getRoutes())
        ->filter(fn (LaravelRoute $r) => str_starts_with($r->uri(), 'api/v1/organisations/{organisation}'))
        ->reject(function (LaravelRoute $r) {
            $mw = $r->gatherMiddleware();

            return in_array('tenant', $mw, true) && (in_array('auth:sanctum', $mw, true) || in_array('auth', $mw, true));
        })
        ->map(fn ($r) => $r->uri())->values()->all();

    expect($unprotected)->toBe([]);
});

it('answers 401 to anonymous callers on every tenant route', function () {
    $failures = [];
    foreach ($this->routes as $route) {
        foreach (routeMethods($route) as $method) {
            $status = call($this, $method, $route, $this->A['ids'], payloadFor($route, $this->A['ids']))->status();
            if ($status !== 401) {
                $failures[] = "{$method} {$route->uri()} -> {$status}";
            }
        }
    }
    expect($failures)->toBe([]);
});

it('works for a genuine member on their own organisation (positive control)', function () {
    Sanctum::actingAs($this->memberOf($this->A['org']), ['*']);

    $failures = [];
    foreach ($this->routes as $route) {
        foreach (routeMethods($route) as $method) {
            $res = call($this, $method, $route, $this->A['ids'], payloadFor($route, $this->A['ids']));
            if (! reachedBusinessLogic($route, $res)) {
                $failures[] = "{$method} {$route->uri()} -> {$res->status()}";
            }
        }
    }
    expect($failures)->toBe([]);
});

it('answers 404 to an outsider using another organisation\'s path, with that organisation\'s real ids', function () {
    Sanctum::actingAs($this->memberOf($this->B['org']), ['*']);

    $failures = [];
    foreach ($this->routes as $route) {
        foreach (routeMethods($route) as $method) {
            $res = call($this, $method, $route, $this->A['ids'], payloadFor($route, $this->A['ids']));
            if ($res->status() !== 404 || str_contains($res->getContent(), $this->A['ids']['canaryEvent'])) {
                $failures[] = "{$method} {$route->uri()} -> {$res->status()}";
            }
        }
    }
    expect($failures)->toBe([]);
});

it('answers 404 when a member reaches for another organisation\'s resource ids inside their own organisation', function () {
    Sanctum::actingAs($this->memberOf($this->A['org']), ['*']);
    $failures = [];

    foreach ($this->routes as $route) {
        $resourceParams = array_values(array_diff(routeParams($route), ['organisation']));

        foreach (routeMethods($route) as $method) {
            // Path parameters: swap each resource id for organisation B's id, one at a time.
            foreach ($resourceParams as $swap) {
                $params = array_merge($this->A['ids'], [$swap => $this->B['ids'][$swap]]);
                $status = call($this, $method, $route, $params, payloadFor($route, $this->A['ids']))->status();
                if ($status !== 404) {
                    $failures[] = "{$method} {$route->uri()} with foreign {{$swap}} -> {$status}";
                }
            }

            // Body-supplied ids: a parent id from another organisation must be rejected by validation.
            $payload = payloadFor($route, $this->A['ids']);
            if (isset($payload['event_id'])) {
                $payload['event_id'] = $this->B['ids']['canaryEvent'];
                $before = $this->tenant()->withoutTenancy('test', fn () => CanaryMatch::count());
                $status = call($this, $method, $route, $this->A['ids'], $payload)->status();
                $after = $this->tenant()->withoutTenancy('test', fn () => CanaryMatch::count());
                if ($status !== 422 || $after !== $before) {
                    $failures[] = "{$method} {$route->uri()} with foreign body event_id -> {$status} (rows {$before}->{$after})";
                }
            }
        }
    }
    expect($failures)->toBe([]);
});

it('answers 404 when a member of A calls B\'s organisation path with B\'s own ids', function () {
    Sanctum::actingAs($this->memberOf($this->A['org']), ['*']);

    $failures = [];
    foreach ($this->routes as $route) {
        foreach (routeMethods($route) as $method) {
            $status = call($this, $method, $route, $this->B['ids'], payloadFor($route, $this->B['ids']))->status();
            if ($status !== 404) {
                $failures[] = "{$method} {$route->uri()} -> {$status}";
            }
        }
    }
    expect($failures)->toBe([]);
});

it('treats suspended memberships, invited-only users and disabled users as outsiders', function (string $case) {
    $user = match ($case) {
        'suspended' => $this->memberOf($this->A['org'], 'suspended'),
        'invited' => $this->memberOf($this->A['org'], 'invited'),
        'disabled' => tap($this->memberOf($this->A['org']), fn ($u) => $u->forceFill(['disabled_at' => now()])->save()),
    };
    Sanctum::actingAs($user, ['*']);

    $failures = [];
    foreach ($this->routes as $route) {
        foreach (routeMethods($route) as $method) {
            $status = call($this, $method, $route, $this->A['ids'], payloadFor($route, $this->A['ids']))->status();
            if ($status !== 404) {
                $failures[] = "{$method} {$route->uri()} -> {$status}";
            }
        }
    }
    expect($failures)->toBe([]);
})->with(['suspended', 'invited', 'disabled']);

it('treats a member of a suspended organisation as an outsider', function () {
    $user = $this->memberOf($this->A['org']);
    $this->A['org']->forceFill(['status' => 'suspended'])->save();
    Sanctum::actingAs($user, ['*']);

    expect(call($this, 'GET', $this->routes[0], $this->A['ids'])->status())->toBe(404);
});

describe('platform administrators', function () {
    it('can reach any organisation, and EVERY such request is audited', function () {
        Sanctum::actingAs($this->platformAdmin(), ['*']);
        $count = 0;

        foreach ($this->routes as $route) {
            foreach (routeMethods($route) as $method) {
                $res = call($this, $method, $route, $this->B['ids'], payloadFor($route, $this->B['ids']));
                expect(reachedBusinessLogic($route, $res))->toBeTrue("{$method} {$route->uri()} -> {$res->status()}");
                $count++;
            }
        }

        $logs = AuditLog::query()->where('action', 'platform_access')->get();
        expect($logs)->toHaveCount($count)
            ->and($logs->every(fn ($l) => $l->platform_access === true && $l->organisation_id === $this->B['ids']['organisation'] && $l->actor_id !== null && $l->request_id !== null))->toBeTrue();
    });

    it('writes no platform audit rows for ordinary members', function () {
        Sanctum::actingAs($this->memberOf($this->A['org']), ['*']);
        call($this, 'GET', $this->routes[0], $this->A['ids']);

        expect(AuditLog::query()->where('action', 'platform_access')->count())->toBe(0);
    });

    it('get 404 (and no audit row) for organisations that do not exist or ids that are malformed', function () {
        Sanctum::actingAs($this->platformAdmin(), ['*']);
        $route = $this->routes[0];

        foreach ([(string) Str::uuid(), 'not-a-uuid', '1'] as $id) {
            expect(call($this, 'GET', $route, array_merge($this->A['ids'], ['organisation' => $id]))->status())->toBe(404);
        }
        expect(AuditLog::count())->toBe(0);
    });

    it('lose their privileges when disabled', function () {
        $admin = $this->platformAdmin();
        $admin->forceFill(['disabled_at' => now()])->save();
        Sanctum::actingAs($admin, ['*']);

        expect(call($this, 'GET', $this->routes[0], $this->A['ids'])->status())->toBe(404)
            ->and(AuditLog::count())->toBe(0);
    });
});

it('never leaks tenant context between consecutive requests', function () {
    Sanctum::actingAs($this->memberOf($this->A['org']), ['*']);
    call($this, 'GET', $this->routes[0], $this->A['ids']);

    expect($this->tenant()->id())->toBeNull()
        ->and(fn () => CanaryEvent::query()->get())->toThrow(MissingTenantContext::class);
});
