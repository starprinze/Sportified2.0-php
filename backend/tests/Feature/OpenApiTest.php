<?php

use Illuminate\Support\Facades\Gate;

it('generates an OpenAPI document for the v1 API', function () {
    Gate::define('viewApiDocs', fn ($user = null) => true);

    $doc = $this->getJson('/docs/api.json')->assertOk()->json();

    expect($doc['openapi'])->toStartWith('3.')
        ->and($doc['info']['title'])->not->toBeEmpty()
        ->and(array_keys($doc['paths']))->toContain('/health');
});

it('serves a JSON root so a bare request does not expose a framework page', function () {
    $this->getJson('/')->assertOk()->assertJsonStructure(['name', 'api']);
});
