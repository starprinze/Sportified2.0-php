<?php

namespace App\Modules\Events\Http\Requests;

use App\Modules\Events\Models\Competition;
use App\Modules\Events\Models\Event;
use App\Modules\Events\Models\Season;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** Create and update. `sport` (the key the frontend uses) is stored as sport_key. */
final class EventRequest extends FormRequest
{
    public function rules(): array
    {
        $creating = $this->isMethod('POST');
        $req = $creating ? 'required' : 'sometimes';
        // Existence is checked through the tenant-scoped models, so another organisation's ids simply do not exist here.
        $own = fn (string $model) => function (string $attr, mixed $value, \Closure $fail) use ($model) {
            if ($value !== null && ! $model::query()->whereKey($value)->exists()) {
                $fail("The selected {$attr} is invalid.");
            }
        };

        return [
            'name' => [$req, 'string', 'min:2', 'max:150'],
            'sport' => [$req, 'string', Rule::exists('sports', 'key')->where('active', true)],
            'start_date' => [$req, 'date_format:Y-m-d'],
            'end_date' => [$req, 'date_format:Y-m-d', 'after_or_equal:start_date'],
            'format' => ['sometimes', 'string', Rule::in(Event::FORMATS)],
            'description' => ['sometimes', 'nullable', 'string', 'max:2000'],
            'competition_id' => ['sometimes', 'nullable', 'uuid', $own(Competition::class)],
            'season_id' => ['sometimes', 'nullable', 'uuid', $own(Season::class)],
            // Creation only; afterwards these have their own endpoints.
            'status' => [$creating ? 'sometimes' : 'prohibited', 'string', Rule::in(Event::STATUSES)],
            'visibility' => [$creating ? 'sometimes' : 'prohibited', 'string', Rule::in(Event::VISIBILITIES)],
        ];
    }

    /** Validated event columns (sport -> sport_key); status and visibility are handled separately by the lifecycle. */
    public function eventData(): array
    {
        $d = collect($this->validated())->except(['status', 'visibility', 'sport'])->all();
        if ($this->has('sport')) {
            $d['sport_key'] = $this->validated('sport');
        }

        return $d;
    }
}
