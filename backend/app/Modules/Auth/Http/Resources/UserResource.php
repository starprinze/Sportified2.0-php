<?php

namespace App\Modules\Auth\Http\Resources;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin User */
final class UserResource extends JsonResource
{
    public static $wrap = 'data';

    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'email' => $this->email,
            'username' => $this->username,
            'email_verified' => $this->email_verified_at !== null,
            'platform_role' => $this->platform_role,
            'is_platform_admin' => $this->isPlatformAdmin(),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
