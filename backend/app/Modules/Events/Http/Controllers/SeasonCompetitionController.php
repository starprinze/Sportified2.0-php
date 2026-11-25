<?php

namespace App\Modules\Events\Http\Controllers;

use App\Core\Audit\AuditLogger;
use App\Http\Controllers\Controller;
use App\Modules\Events\Models\Competition;
use App\Modules\Events\Models\Event;
use App\Modules\Events\Models\Season;
use App\Modules\Permissions\RoleMatrix;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

/** Seasons and competitions of the current organisation. */
final class SeasonCompetitionController extends Controller
{
    public function __construct(private readonly AuditLogger $audit) {}

    public function seasons(): JsonResponse
    {
        return response()->json(['data' => Season::orderByDesc('starts_on')->orderBy('name')->get()->map(fn (Season $s) => $this->season($s))]);
    }

    public function storeSeason(Request $request): JsonResponse
    {
        Gate::authorize(RoleMatrix::EVENTS_MANAGE);
        $season = new Season($request->validate($this->seasonRules()));
        $season->save();
        $this->audit->record('season.created', $season);

        return response()->json(['data' => $this->season($season)], 201);
    }

    public function updateSeason(Request $request, string $season): JsonResponse
    {
        Gate::authorize(RoleMatrix::EVENTS_MANAGE);
        $model = Season::findOrFail($season);
        $model->update($request->validate($this->seasonRules($model->id, true)));

        return response()->json(['data' => $this->season($model)]);
    }

    public function destroySeason(string $season): Response
    {
        Gate::authorize(RoleMatrix::EVENTS_MANAGE);
        $model = Season::findOrFail($season);
        abort_if(Event::where('season_id', $model->id)->exists(), 422, 'This season has events.');
        $model->delete();

        return response()->noContent();
    }

    public function competitions(): JsonResponse
    {
        return response()->json(['data' => Competition::orderBy('name')->get()->map(fn (Competition $c) => $this->competition($c))]);
    }

    public function storeCompetition(Request $request): JsonResponse
    {
        Gate::authorize(RoleMatrix::EVENTS_MANAGE);
        $data = $request->validate($this->competitionRules());
        $competition = new Competition($data);
        $competition->slug = $this->competitionSlug($data['name']);
        $competition->save();
        $this->audit->record('competition.created', $competition);

        return response()->json(['data' => $this->competition($competition)], 201);
    }

    public function updateCompetition(Request $request, string $competition): JsonResponse
    {
        Gate::authorize(RoleMatrix::EVENTS_MANAGE);
        $model = Competition::findOrFail($competition);
        $model->update($request->validate($this->competitionRules(true)));

        return response()->json(['data' => $this->competition($model)]);
    }

    public function destroyCompetition(string $competition): Response
    {
        Gate::authorize(RoleMatrix::EVENTS_MANAGE);
        $model = Competition::findOrFail($competition);
        abort_if(Event::where('competition_id', $model->id)->exists(), 422, 'This competition has events.');
        $model->delete();

        return response()->noContent();
    }

    private function seasonRules(?string $ignore = null, bool $partial = false): array
    {
        $req = $partial ? 'sometimes' : 'required';

        return [
            'name' => [$req, 'string', 'min:2', 'max:120', function (string $attr, mixed $value, \Closure $fail) use ($ignore) {
                // Tenant-scoped query: only this organisation's seasons are compared.
                if (Season::query()->where('name', $value)->when($ignore, fn ($q) => $q->whereKeyNot($ignore))->exists()) {
                    $fail('A season with that name already exists.');
                }
            }],
            'starts_on' => ['sometimes', 'nullable', 'date_format:Y-m-d'],
            'ends_on' => ['sometimes', 'nullable', 'date_format:Y-m-d', 'after_or_equal:starts_on'],
        ];
    }

    private function competitionRules(bool $partial = false): array
    {
        $req = $partial ? 'sometimes' : 'required';

        return [
            'name' => [$req, 'string', 'min:2', 'max:150'],
            'sport_key' => [$req, 'string', Rule::exists('sports', 'key')->where('active', true)],
            'description' => ['sometimes', 'nullable', 'string', 'max:2000'],
        ];
    }

    private function competitionSlug(string $name): string
    {
        $base = Str::limit(Str::slug($name), 80, '') ?: 'competition';
        $slug = $base;
        for ($i = 2; Competition::withTrashed()->where('slug', $slug)->exists(); $i++) {
            $slug = $base.'-'.$i;
        }

        return $slug;
    }

    private function season(Season $s): array
    {
        return ['id' => $s->id, 'name' => $s->name, 'starts_on' => $s->starts_on?->toDateString(), 'ends_on' => $s->ends_on?->toDateString()];
    }

    private function competition(Competition $c): array
    {
        return ['id' => $c->id, 'name' => $c->name, 'slug' => $c->slug, 'sport' => $c->sport_key, 'description' => $c->description];
    }
}
