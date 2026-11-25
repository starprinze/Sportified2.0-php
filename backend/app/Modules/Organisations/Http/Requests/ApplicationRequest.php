<?php

namespace App\Modules\Organisations\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

final class ApplicationRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'min:2', 'max:150'],
            'type' => ['required', 'string', 'in:independent,school,university,club,league,company,other'],
            'country' => ['nullable', 'string', 'size:2', 'alpha'],
            'contact_email' => ['required', 'string', 'email', 'max:255'],
            'contact_phone' => ['nullable', 'string', 'max:40'],
            'description' => ['nullable', 'string', 'max:2000'],
            'sports' => ['nullable', 'array', 'max:20'],
            'sports.*' => ['string', 'max:60'],
        ];
    }
}
