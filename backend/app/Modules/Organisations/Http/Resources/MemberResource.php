<?php

namespace App\Modules\Organisations\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** A membership row, with the member's role in this organisation (set by the controller as `role`). */
final class MemberResource extends JsonResource
{
    public static $wrap = 'data';

    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'status' => $this->status,
            'role' => $this->role ?? null,
            'user' => ['id' => $this->user->id, 'name' => $this->user->name, 'email' => $this->user->email],
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
