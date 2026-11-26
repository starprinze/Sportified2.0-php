<?php

namespace App\Modules\Standings\Http\Controllers;

use App\Core\Audit\AuditLogger;
use App\Http\Controllers\Controller;
use App\Modules\Events\Models\Event;
use App\Modules\Events\Queries\EventDirectory;
use App\Modules\Permissions\RoleMatrix;
use App\Modules\Standings\Listeners\SnapshotStandings;
use App\Modules\Standings\StandingsCalculator;
use App\Modules\Standings\StandingSnapshot;
use App\Modules\Teams\Queries\PublicTeams;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Str;

final class StandingsController extends Controller
{
    public function __construct(private readonly StandingsCalculator $calculator) {}

    /** Public: only events visitors may see. Computed inside the event's tenant context. */
    public function publicShow(string $event, EventDirectory $events, PublicTeams $teams): JsonResponse
    {
        $found = Str::isUuid($event) ? $events->publicFind($event) : null;
        abort_if($found === null, 404);

        return response()->json(['data' => $events->asTenant($found, fn () => $this->calculator->forEvent($found))]);
    }

    public function show(string $event): JsonResponse
    {
        return response()->json(['data' => $this->calculator->forEvent(Event::findOrFail($event))]);
    }

    public function history(string $event): JsonResponse
    {
        $found = Event::findOrFail($event);

        return response()->json(['data' => StandingSnapshot::where('event_id', $found->id)->orderBy('created_at')->orderBy('id')->get()->map(fn ($s) => [
            'id' => $s->id, 'match_id' => $s->match_id, 'cause' => $s->cause, 'created_at' => $s->created_at?->toIso8601String(), 'rows' => $s->rows,
        ])]);
    }

    /** Recompute from the matches and store a snapshot. Nothing is overwritten: earlier snapshots stay. */
    public function recalculate(string $event, AuditLogger $audit): JsonResponse
    {
        Gate::authorize(RoleMatrix::FIXTURES_MANAGE);
        $found = Event::findOrFail($event);
        $snap = SnapshotStandings::write($this->calculator, $found, null, 'recalculation');
        $audit->record('standings.recalculated', $found, ['snapshot' => $snap->id]);

        return response()->json(['data' => $snap->rows]);
    }
}
