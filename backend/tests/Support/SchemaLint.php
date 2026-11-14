<?php

namespace Tests\Support;

use Illuminate\Support\Facades\DB;

/**
 * Structural rules every tenant-owned table must satisfy. The check itself is a pure function over an introspected
 * schema, so the tests can also prove it catches violations (not only that today's schema passes).
 *
 * @phpstan-type Schema array<string, array{columns: array<string, array{nullable: bool}>, indexes: list<list<string>>, foreign_keys: list<array{columns: list<string>, table: string, referenced: list<string>}>}>
 */
final class SchemaLint
{
    /**
     * @param  array<string, mixed>  $schema
     * @param  list<string>  $tenantTables  tables mapped by a TenantModel
     * @param  list<string>  $exempt  tables that carry organisation_id on purpose but are not tenant-scoped models
     * @return list<string> human-readable problems (empty when the schema is sound)
     */
    public static function problems(array $schema, array $tenantTables, array $exempt): array
    {
        $problems = [];

        foreach ($schema as $table => $info) {
            if (isset($info['columns']['organisation_id']) && ! in_array($table, $exempt, true) && ! in_array($table, $tenantTables, true)) {
                $problems[] = "{$table}: has organisation_id but no TenantModel maps to it (and it is not exempt)";
            }
        }

        foreach ($tenantTables as $table) {
            $info = $schema[$table] ?? null;
            if ($info === null) {
                $problems[] = "{$table}: mapped by a TenantModel but does not exist";

                continue;
            }

            if (! isset($info['columns']['organisation_id'])) {
                $problems[] = "{$table}: tenant table has no organisation_id column";

                continue;
            }
            if ($info['columns']['organisation_id']['nullable']) {
                $problems[] = "{$table}: organisation_id must be NOT NULL";
            }

            $ownerForeignKey = collect($info['foreign_keys'])->contains(
                fn ($fk) => $fk['columns'] === ['organisation_id'] && $fk['table'] === 'organisations' && $fk['referenced'] === ['id'],
            );
            if (! $ownerForeignKey) {
                $problems[] = "{$table}: organisation_id must have a foreign key to organisations.id";
            }

            if (! collect($info['indexes'])->contains(fn ($columns) => ($columns[0] ?? null) === 'organisation_id')) {
                $problems[] = "{$table}: needs an index that starts with organisation_id";
            }

            foreach ($info['foreign_keys'] as $fk) {
                if (in_array($fk['table'], $tenantTables, true) && ! in_array('organisation_id', $fk['columns'], true)) {
                    $problems[] = "{$table}: foreign key (".implode(',', $fk['columns']).") to tenant table {$fk['table']} must be COMPOSITE and include organisation_id";
                }
            }
        }

        return $problems;
    }

    /** @return array<string, mixed> the live schema in the shape problems() expects */
    public static function introspect(): array
    {
        $schema = [];

        foreach (DB::select('SELECT TABLE_NAME AS t, COLUMN_NAME AS c, IS_NULLABLE AS n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE()') as $row) {
            $schema[$row->t]['columns'][$row->c] = ['nullable' => $row->n === 'YES'];
        }

        $indexes = [];
        foreach (DB::select('SELECT TABLE_NAME AS t, INDEX_NAME AS i, COLUMN_NAME AS c FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() ORDER BY TABLE_NAME, INDEX_NAME, SEQ_IN_INDEX') as $row) {
            $indexes[$row->t][$row->i][] = $row->c;
        }
        foreach ($indexes as $table => $byName) {
            $schema[$table]['indexes'] = array_values($byName);
        }

        $fks = [];
        foreach (DB::select('SELECT TABLE_NAME AS t, CONSTRAINT_NAME AS k, COLUMN_NAME AS c, REFERENCED_TABLE_NAME AS rt, REFERENCED_COLUMN_NAME AS rc FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA = DATABASE() AND REFERENCED_TABLE_NAME IS NOT NULL ORDER BY TABLE_NAME, CONSTRAINT_NAME, ORDINAL_POSITION') as $row) {
            $fks[$row->t][$row->k]['columns'][] = $row->c;
            $fks[$row->t][$row->k]['table'] = $row->rt;
            $fks[$row->t][$row->k]['referenced'][] = $row->rc;
        }
        foreach ($schema as $table => &$info) {
            $info['indexes'] ??= [];
            $info['foreign_keys'] = array_values($fks[$table] ?? []);
        }

        return $schema;
    }
}
