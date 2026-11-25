<?php

namespace App\Modules\Events\Http\Controllers;

use App\Core\Tenancy\TenantContext;
use App\Http\Controllers\Controller;
use App\Modules\Events\Actions\EventLifecycle;
use App\Modules\Events\Http\Requests\EventRequest;
use App\Modules\Events\Http\Resources\EventResource;
use App\Modules\Events\Http\Resources\SportResource;
use App\Modules\Events\Models\Sport;
use App\Modules\Events\Queries\EventDirectory;
use App\Modules\Organisations\Models\Organisation;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** Super Admin: every event on the platform, create for any organisation, and the sport registry. */
final class AdminEventController extends Controller
{
    public function index(Request $request, EventDirectory $events): JsonResponse
    {
        return EventResource::collection($events->platformList($request))->response();
    }

    public function store(EventRequest $request, TenantContext $tenant, EventLifecycle $lifecycle): JsonResponse
    {
        $target = Organisation::findOrFail($request->validate(['organisation' => ['required', 'uuid']])['organisation']);

        // Run as that organisation (audited: this is a platform admin acting inside it).
        $event = $tenant->runAs($target->id, fn () => $lifecycle->create($request->eventData(), $request->validated('status'), $request->validated('visibility')));

        return (new EventResource($event->load('organisation:id,name')))->response()->setStatusCode(201);
    }

    public function sports(): JsonResponse
    {
        return SportResource::collection(Sport::orderBy('name')->get())->response();
    }

    public function saveSport(Request $request, string $sport): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:80'], 'icon' => ['nullable', 'string', 'max:16'],
            'category' => ['required', Rule::in(['team', 'individual'])], 'allows_draw' => ['required', 'boolean'],
            'score_label' => ['required', 'string', 'max:40'], 'period_label' => ['required', 'string', 'max:40'],
            'periods' => ['required', 'integer', 'min:1', 'max:20'], 'has_overtime' => ['required', 'boolean'], 'has_penalties' => ['required', 'boolean'],
            'winner_by' => ['required', Rule::in(['higher', 'lower'])],
            'standings_points' => ['required', 'array'], 'standings_points.win' => ['required', 'integer', 'min:0', 'max:10'],
            'standings_points.draw' => ['required', 'integer', 'min:0', 'max:10'], 'standings_points.loss' => ['required', 'integer', 'min:0', 'max:10'],
            'tie_breakers' => ['required', 'array'], 'tie_breakers.*' => [Rule::in(['diff', 'pointsFor', 'wins', 'headToHead'])],
            'event_types' => ['required', 'array'], 'event_types.*' => ['string', 'max:30'],
            'active' => ['sometimes', 'boolean'],
        ]);
        abort_unless(preg_match('/^[a-z][a-z0-9_]{1,39}$/', $sport) === 1, 404);

        $model = Sport::find($sport) ?? tap(new Sport, fn ($s) => $s->key = $sport);
        $model->fill($data)->save();

        return (new SportResource($model))->response()->setStatusCode(200);
    }
}
