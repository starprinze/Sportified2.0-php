<?php

namespace Database\Factories;

use App\Modules\Events\Models\Event;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/** @extends Factory<Event> */
class EventFactory extends Factory
{
    protected $model = Event::class;

    /** Needs an explicit organisation: EventFactory::new()->for($org)... or ->state(['organisation_id' => ...]). */
    public function definition(): array
    {
        $name = fake()->unique()->words(3, true).' Cup';

        return [
            'name' => $name, 'slug' => Str::slug($name).'-'.Str::lower(Str::random(4)), 'sport_key' => 'football',
            'start_date' => now()->addWeek()->toDateString(), 'end_date' => now()->addWeeks(2)->toDateString(),
            'status' => 'upcoming', 'format' => 'single_elim', 'visibility' => 'public', 'published_at' => now(),
        ];
    }

    public function inOrganisation(string $organisationId): static
    {
        return $this->state(['organisation_id' => $organisationId]);
    }
}
