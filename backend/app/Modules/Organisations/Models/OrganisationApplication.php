<?php

namespace App\Modules\Organisations\Models;

use App\Core\Database\Model;
use App\Models\User;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Status, reviewer, decision and organisation are set only by the application actions, never by a client. */
#[Fillable(['name', 'type', 'country', 'contact_email', 'contact_phone', 'description', 'sports'])]
class OrganisationApplication extends Model
{
    public const OPEN = ['submitted', 'under_review', 'needs_info'];

    protected $table = 'organisation_applications';

    protected function casts(): array
    {
        return ['sports' => 'array', 'submitted_at' => 'datetime', 'decided_at' => 'datetime'];
    }

    public function isOpen(): bool
    {
        return in_array($this->status, self::OPEN, true);
    }

    public function applicant(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }
}
