<?php

namespace App\Core\Audit;

use App\Core\Tenancy\TenantContext;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Str;

final class AuditLogger
{
    public function __construct(private readonly TenantContext $tenant) {}

    /**
     * @param  array<string, mixed>  $properties  Never put secrets or full request bodies here.
     */
    public function record(string $action, ?Model $subject = null, array $properties = [], ?string $organisationId = null): AuditLog
    {
        $request = app()->bound('request') ? request() : null;
        $user = auth()->user();

        $log = new AuditLog;
        $log->forceFill([
            'id' => (string) Str::uuid7(),
            'occurred_at' => now(),
            'actor_id' => $user?->getAuthIdentifier(),
            'platform_access' => $this->tenant->platformAccess(),
            'organisation_id' => $organisationId ?? $this->tenant->id(),
            'action' => Str::limit($action, 100, ''),
            'subject_type' => $subject ? $subject::class : null,
            'subject_id' => $subject?->getKey(),
            'request_id' => $request?->attributes->get('request_id'),
            'ip' => $request?->ip(),
            'user_agent' => $request ? Str::limit((string) $request->userAgent(), 255, '') : null,
            'properties' => $properties ?: null,
        ])->save();

        return $log;
    }
}
