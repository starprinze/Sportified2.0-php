<?php

use App\Modules\Organisations\Models\Organisation;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;

it('gives new rows time-ordered UUID v7 ids', function () {
    $a = Organisation::factory()->create();
    $b = Organisation::factory()->create();

    expect(Str::isUuid($a->id))->toBeTrue()
        ->and($a->id[14])->toBe('7')            // version nibble
        ->and(strcmp($a->id, $b->id))->toBeLessThan(0); // ids sort by creation time
})->uses(RefreshDatabase::class);

it('accepts an existing UUID (for example from a recovered legacy export) unchanged', function () {
    $legacy = '3f2b8c1e-9a4d-4f6b-8e21-5d7c0a9b1e44'; // a v4 UUID, as many systems generate
    $org = Organisation::factory()->make();
    $org->id = $legacy;
    $org->save();

    expect(Organisation::find($legacy)?->id)->toBe($legacy);
})->uses(RefreshDatabase::class);
