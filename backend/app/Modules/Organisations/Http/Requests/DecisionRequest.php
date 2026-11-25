<?php

namespace App\Modules\Organisations\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

final class DecisionRequest extends FormRequest
{
    public function rules(): array
    {
        // A note is mandatory when asking for more information or rejecting; optional on approval.
        $needsNote = $this->routeIs('admin.applications.reject', 'admin.applications.info');

        return ['note' => [$needsNote ? 'required' : 'nullable', 'string', 'max:2000']];
    }
}
