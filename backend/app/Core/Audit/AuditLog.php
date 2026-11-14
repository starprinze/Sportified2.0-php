<?php

namespace App\Core\Audit;

use App\Core\Database\Model;
use LogicException;

/**
 * Immutable audit trail row. Append-only at three levels: no mass assignment, model events that refuse updates/deletes,
 * and MySQL triggers (see the migration) that refuse them even for raw SQL.
 */
class AuditLog extends Model
{
    public $timestamps = false;

    protected $table = 'audit_logs';

    protected function casts(): array
    {
        return ['occurred_at' => 'datetime', 'platform_access' => 'boolean', 'properties' => 'array'];
    }

    protected static function booted(): void
    {
        static::updating(fn () => throw new LogicException('Audit log entries are immutable.'));
        static::deleting(fn () => throw new LogicException('Audit log entries cannot be deleted.'));
    }
}
