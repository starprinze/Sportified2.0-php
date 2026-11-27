<?php

use App\Modules\Exports\Services\Csv;
use App\Modules\Exports\Services\SimplePdf;
use Database\Factories\EventFactory;
use Laravel\Sanctum\Sanctum;

beforeEach(function () {
    $this->org = $this->makeOrganisation();
    $this->base = "/api/v1/organisations/{$this->org->id}";
    $this->event = $this->tenant()->runAs($this->org->id, fn () => EventFactory::new()->inOrganisation($this->org->id)->create(['name' => 'Cup =HYPERLINK("x")']));
});

it('neutralises spreadsheet formulas and escapes quotes', function () {
    expect(Csv::cell('=1+1'))->toBe('"\'=1+1"')->and(Csv::cell('a"b'))->toBe('"a""b"')->and(Csv::cell(-5))->toBe('"-5"');
});

it('writes a structurally valid PDF with escaped text and several pages', function () {
    $pdf = SimplePdf::render('T', array_fill(0, 200, ['Line (with) \\ parens é', 9]));
    expect($pdf)->toStartWith('%PDF-1.4')->and($pdf)->toContain('%%EOF')->and(substr_count($pdf, '/Type /Page '))->toBeGreaterThan(1);
    preg_match('/startxref\n(\d+)/', $pdf, $m);
    expect(substr($pdf, (int) $m[1], 4))->toBe('xref');
});

it('exports CSV and PDF for managers only', function () {
    Sanctum::actingAs($this->memberOf($this->org, 'active', 'viewer'), ['*']);
    $this->getJson("{$this->base}/events/{$this->event->id}/export")->assertForbidden();

    Sanctum::actingAs($this->memberOf($this->org, 'active', 'organiser'), ['*']);
    $csv = $this->getJson("{$this->base}/events/{$this->event->id}/export?format=csv")->assertOk()->json('data');
    expect($csv['mime'])->toBe('text/csv')->and(base64_decode($csv['data']))->toContain('Fixtures')->toContain('Standings');
    $pdf = $this->getJson("{$this->base}/events/{$this->event->id}/export?format=pdf")->assertOk()->json('data');
    expect(base64_decode($pdf['data']))->toStartWith('%PDF');
    $this->getJson("{$this->base}/events/{$this->event->id}/export?format=docx")->assertStatus(422);
});

it('does not export another organisation\'s event', function () {
    $other = $this->makeOrganisation();
    Sanctum::actingAs($this->memberOf($other, 'active', 'organiser'), ['*']);
    $this->getJson("/api/v1/organisations/{$other->id}/events/{$this->event->id}/export")->assertNotFound();
});
