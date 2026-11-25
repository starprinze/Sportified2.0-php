<?php

namespace App\Modules\Organisations\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

final class UpdateOrganisationRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'name' => ['sometimes', 'required', 'string', 'min:2', 'max:150'],
            'type' => ['sometimes', 'required', 'string', 'in:independent,school,university,club,league,company,other'],
            'country' => ['sometimes', 'nullable', 'string', 'size:2', 'alpha'],
            'description' => ['sometimes', 'nullable', 'string', 'max:2000'],
        ];
    }
}
