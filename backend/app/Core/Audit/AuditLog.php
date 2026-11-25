<?php

namespace App\Core\Audit;

use App\Core\Database\Model;
use App\Models\User;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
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

    public function actor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'actor_id');
    }

    public function scopeForOrganisation($query, string $organisationId)
    {
        return $query->where('organisation_id', $organisationId);
    }

    /** The shape the platform admin API returns. */
    public function toSummary(): array
    {
        return [
            'id' => $this->id, 'action' => $this->action, 'actor_id' => $this->actor_id, 'actor_email' => $this->relationLoaded('actor') ? $this->actor?->email : null, 'organisation' => $this->organisation_id,
            'platform_access' => $this->platform_access, 'subject_type' => $this->subject_type, 'subject_id' => $this->subject_id,
            'properties' => $this->properties, 'occurred_at' => $this->occurred_at?->toIso8601String(),
        ];
    }

    protected static function booted(): void
    {
        static::updating(fn () => throw new LogicException('Audit log entries are immutable.'));
        static::deleting(fn () => throw new LogicException('Audit log entries cannot be deleted.'));
    }
}
