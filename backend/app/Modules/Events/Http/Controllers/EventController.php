<?php

namespace App\Modules\Events\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Events\Actions\EventLifecycle;
use App\Modules\Events\Http\Requests\EventRequest;
use App\Modules\Events\Http\Resources\EventResource;
use App\Modules\Events\Models\Event;
use App\Modules\Permissions\RoleMatrix;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

/** Events of the current organisation (tenant context). Any member may read; `events.manage` may write. */
final class EventController extends Controller
{
    public function __construct(private readonly EventLifecycle $lifecycle) {}

    public function index(Request $request): JsonResponse
    {
        $page = Event::query()->with('organisation:id,name')
            ->when($request->query('status'), fn ($q, $v) => $q->where('status', (string) $v))
            ->when($request->boolean('active'), fn ($q) => $q->where('status', '!=', 'archived'))
            ->orderByDesc('start_date')->orderBy('id')->paginate(min((int) $request->query('per_page', 50), 100));

        return EventResource::collection($page)->response();
    }

    public function show(string $event): JsonResponse
    {
        return (new EventResource(Event::findOrFail($event)))->response()->setStatusCode(200);
    }

    public function store(EventRequest $request): JsonResponse
    {
        Gate::authorize(RoleMatrix::EVENTS_MANAGE);

        $event = $this->lifecycle->create($request->eventData(), $request->validated('status'), $request->validated('visibility'));

        return (new EventResource($event))->response()->setStatusCode(201);
    }

    public function update(EventRequest $request, string $event): JsonResponse
    {
        Gate::authorize(RoleMatrix::EVENTS_MANAGE);

        $model = Event::findOrFail($event);
        $model->update($request->eventData());

        return (new EventResource($model))->response()->setStatusCode(200);
    }

    public function destroy(string $event): Response
    {
        Gate::authorize(RoleMatrix::EVENTS_MANAGE);
        $this->lifecycle->delete(Event::findOrFail($event));

        return response()->noContent();
    }

    public function setStatus(Request $request, string $event): JsonResponse
    {
        Gate::authorize(RoleMatrix::EVENTS_MANAGE);
        $data = $request->validate(['status' => ['required', 'string', Rule::in(Event::STATUSES)]]);

        return (new EventResource($this->lifecycle->setStatus(Event::findOrFail($event), $data['status'])))->response()->setStatusCode(200);
    }

    public function setVisibility(Request $request, string $event): JsonResponse
    {
        Gate::authorize(RoleMatrix::EVENTS_MANAGE);
        $data = $request->validate(['visibility' => ['required', 'string', Rule::in(Event::VISIBILITIES)]]);

        return (new EventResource($this->lifecycle->setVisibility(Event::findOrFail($event), $data['visibility'])))->response()->setStatusCode(200);
    }
}
