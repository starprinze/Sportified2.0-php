<?php

use Laravel\Sanctum\Sanctum;

it('sends hardening headers on API responses', function () {
    $r = $this->getJson('/api/v1/health')->assertOk();
    expect($r->headers->get('X-Content-Type-Options'))->toBe('nosniff')
        ->and($r->headers->get('X-Frame-Options'))->toBe('DENY')
        ->and($r->headers->get('Content-Security-Policy'))->toContain("default-src 'none'");
});

it('does not let browsers or proxies cache signed-in responses', function () {
    Sanctum::actingAs($this->memberOf($this->makeOrganisation(), 'active', 'viewer'), ['*']);
    expect($this->getJson('/api/v1/me/notifications/unread-count')->headers->get('Cache-Control'))->toContain('no-store');
});
