<?php

namespace App\Modules\Organisations\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

final class ApplicationResource extends JsonResource
{
    public static $wrap = 'data';

    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id, 'name' => $this->name, 'type' => $this->type, 'country' => $this->country,
            'contact_email' => $this->contact_email, 'contact_phone' => $this->contact_phone, 'description' => $this->description,
            'sports' => $this->sports ?? [], 'status' => $this->status, 'decision_note' => $this->decision_note,
            'organisation' => $this->organisation_id ? ['id' => $this->organisation_id] : null,
            'applicant' => $this->whenLoaded('applicant', fn () => ['id' => $this->applicant->id, 'name' => $this->applicant->name, 'email' => $this->applicant->email]),
            'submitted_at' => $this->submitted_at?->toIso8601String(), 'decided_at' => $this->decided_at?->toIso8601String(),
        ];
    }
}
