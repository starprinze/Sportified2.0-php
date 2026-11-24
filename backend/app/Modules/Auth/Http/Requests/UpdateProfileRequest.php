<?php

namespace App\Modules\Auth\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** Name and username only. Changing the email address needs its own verified flow (not part of Stage 2). */
final class UpdateProfileRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'name' => ['sometimes', 'required', 'string', 'max:120'],
            'username' => ['sometimes', 'nullable', 'string', 'min:3', 'max:50', 'regex:/^[A-Za-z0-9_.-]+$/',
                Rule::unique('users', 'username')->ignore($this->user()->getKey(), 'id')],
        ];
    }
}
