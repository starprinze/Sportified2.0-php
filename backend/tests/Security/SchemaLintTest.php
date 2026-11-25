<?php

use Tests\Support\SchemaLint;
use Tests\Support\TenantModels;

/** Tables that carry organisation_id on purpose but are not tenant-scoped models. */
const EXEMPT_TABLES = [
    'organisation_memberships', // defines membership itself; read by the tenant middleware before any context exists
    'audit_logs',               // must outlive its organisation; no foreign key by design
    'organisation_applications', // pre-tenant: exists before its organisation; organisation_id is only the approval outcome
    'roles',                    // Spatie: NULL organisation_id = global role definition shared by all organisations
    'model_has_roles',          // Spatie assignments: composite FK to organisation_memberships enforces the tenant link
    'model_has_permissions',    // Spatie (unused: permissions come from roles)
];

it('finds the canary models, so the lint cannot pass vacuously', function () {
    expect(TenantModels::tables())->toContain('canary_events', 'canary_matches');
});

it('the live schema satisfies every tenant-table rule', function () {
    $problems = SchemaLint::problems(SchemaLint::introspect(), TenantModels::tables(), EXEMPT_TABLES);

    expect($problems)->toBe([]);
});

describe('the lint itself detects violations', function () {
    $good = fn () => [
        'organisations' => ['columns' => ['id' => ['nullable' => false]], 'indexes' => [['id']], 'foreign_keys' => []],
        'events' => [
            'columns' => ['id' => ['nullable' => false], 'organisation_id' => ['nullable' => false]],
            'indexes' => [['organisation_id', 'id'], ['organisation_id']],
            'foreign_keys' => [['columns' => ['organisation_id'], 'table' => 'organisations', 'referenced' => ['id']]],
        ],
    ];

    it('accepts a sound schema', function () use ($good) {
        expect(SchemaLint::problems($good(), ['events'], []))->toBe([]);
    });

    it('flags a table with organisation_id but no tenant model', function () use ($good) {
        $schema = $good();
        expect(SchemaLint::problems($schema, [], []))->toHaveCount(1)->and(SchemaLint::problems($schema, [], [])[0])->toContain('no TenantModel');
    });

    it('flags a nullable organisation_id', function () use ($good) {
        $schema = $good();
        $schema['events']['columns']['organisation_id']['nullable'] = true;
        expect(implode('|', SchemaLint::problems($schema, ['events'], [])))->toContain('NOT NULL');
    });

    it('flags a missing foreign key to organisations', function () use ($good) {
        $schema = $good();
        $schema['events']['foreign_keys'] = [];
        expect(implode('|', SchemaLint::problems($schema, ['events'], [])))->toContain('foreign key to organisations.id');
    });

    it('flags a missing organisation_id index', function () use ($good) {
        $schema = $good();
        $schema['events']['indexes'] = [['id']];
        expect(implode('|', SchemaLint::problems($schema, ['events'], [])))->toContain('index that starts with organisation_id');
    });

    it('flags a non-composite foreign key between tenant tables', function () use ($good) {
        $schema = $good();
        $schema['matches'] = [
            'columns' => ['id' => ['nullable' => false], 'organisation_id' => ['nullable' => false], 'event_id' => ['nullable' => false]],
            'indexes' => [['organisation_id']],
            'foreign_keys' => [
                ['columns' => ['organisation_id'], 'table' => 'organisations', 'referenced' => ['id']],
                ['columns' => ['event_id'], 'table' => 'events', 'referenced' => ['id']], // NOT composite: the dangerous kind
            ],
        ];
        expect(implode('|', SchemaLint::problems($schema, ['events', 'matches'], [])))->toContain('must be COMPOSITE');
    });
});
