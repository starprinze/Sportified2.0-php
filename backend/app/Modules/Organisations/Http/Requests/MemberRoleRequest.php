<?php

namespace App\Modules\Organisations\Http\Requests;

use App\Modules\Permissions\RoleMatrix;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

final class MemberRoleRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'role' => ['required', 'string', Rule::in(RoleMatrix::ROLES)],
            // Adding a member: an existing account, found by email (invitation emails for new accounts come later).
            'email' => [$this->isMethod('POST') ? 'required' : 'prohibited', 'string', 'email', 'max:255'],
        ];
    }
}
