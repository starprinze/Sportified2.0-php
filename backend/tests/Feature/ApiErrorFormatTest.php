<?php

use App\Core\Http\ApiExceptionRenderer;
use App\Core\Tenancy\Exceptions\CrossTenantWrite;
use App\Core\Tenancy\Exceptions\MissingTenantContext;
use Illuminate\Http\Exceptions\ThrottleRequestsException;
use Laravel\Sanctum\Sanctum;

it('serves a health check', function () {
    $this->getJson('/api/v1/health')->assertOk()->assertExactJson(['status' => 'ok']);
});

it('has the framework health endpoint too', fn () => $this->get('/up')->assertOk());

describe('error shape {message, code, errors?}', function () {
    it('401 for unauthenticated callers', function () {
        $org = $this->makeOrganisation();
        $this->getJson("/api/v1/organisations/{$org->id}/canary-events")
            ->assertStatus(401)->assertExactJson(['message' => 'Unauthenticated.', 'code' => 'unauthenticated']);
    });

    it('404 for unknown API paths, without internals', function () {
        $res = $this->getJson('/api/v1/nope')->assertStatus(404);
        expect($res->json())->toBe(['message' => 'Not found.', 'code' => 'not_found']);
    });

    it('405 for a wrong method', function () {
        $this->postJson('/api/v1/health')->assertStatus(405)->assertJson(['code' => 'method_not_allowed', 'message' => 'Method not allowed.']);
    });

    it('422 with per-field errors', function () {
        $org = $this->makeOrganisation();
        Sanctum::actingAs($this->memberOf($org), ['*']);

        $res = $this->postJson("/api/v1/organisations/{$org->id}/canary-events", [])->assertStatus(422);
        expect($res->json('code'))->toBe('validation_failed')
            ->and($res->json('errors.name'))->toBeArray()->not->toBeEmpty()
            ->and($res->json('message'))->toBeString();
    });

    it('500 never leaks internals when debug is off', function () {
        config(['app.debug' => false]);
        $res = $this->getJson('/api/v1/canary-boom')->assertStatus(500);

        expect($res->json())->toBe(['message' => 'Server error.', 'code' => 'server_error'])
            ->and($res->getContent())->not->toContain('secret internal detail');
    });

    it('500 shows detail in debug mode (local development only)', function () {
        config(['app.debug' => true]);
        $this->getJson('/api/v1/canary-boom')->assertStatus(500)->assertJsonPath('debug.detail', 'secret internal detail');
    });

    it('tenant violations are server errors with no detail, never client errors', function (Throwable $e) {
        config(['app.debug' => false]);
        $res = ApiExceptionRenderer::respond($e);
        expect($res->getStatusCode())->toBe(500)->and($res->getData(true))->toBe(['message' => 'Server error.', 'code' => 'tenant_violation']);
    })->with([
        fn () => MissingTenantContext::for('x'),
        fn () => new CrossTenantWrite('moved'),
    ]);

    it('429 keeps Retry-After', function () {
        $res = ApiExceptionRenderer::respond(new ThrottleRequestsException('slow down', null, ['Retry-After' => '30']));
        expect($res->getStatusCode())->toBe(429)
            ->and($res->headers->get('Retry-After'))->toBe('30')
            ->and($res->getData(true)['code'])->toBe('too_many_requests');
    });
});
