<?php

namespace App\Modules\Teams\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Events\Http\Resources\PublicEventResource;
use App\Modules\Events\Queries\EventDirectory;
use App\Modules\Teams\Http\Resources\PublicEntryResource;
use App\Modules\Teams\Queries\PublicTeams;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Str;

/** Public, unauthenticated reads of one event's teams and rosters. */
final class PublicTeamController extends Controller
{
    public function index(string $event, EventDirectory $events, PublicTeams $teams): JsonResponse
    {
        $found = Str::isUuid($event) ? $events->publicFind($event) : null;
        abort_if($found === null, 404);

        return PublicEntryResource::collection($teams->forEvent($found))->response();
    }

    public function show(string $event, string $entry, EventDirectory $events, PublicTeams $teams): JsonResponse
    {
        $found = Str::isUuid($event) ? $events->publicFind($event) : null;
        $row = $found !== null && Str::isUuid($entry) ? $teams->find($found, $entry) : null;
        abort_if($row === null, 404);

        return (new PublicEntryResource($row))->response()->setStatusCode(200);
    }

    /** A team page from the entry id alone: the entry, its event, and the same team's other appearances (same identity, never same name). */
    public function profile(string $entry, PublicTeams $teams): JsonResponse
    {
        $row = Str::isUuid($entry) ? $teams->findVisible($entry) : null;
        abort_if($row === null, 404);

        return response()->json(['data' => [
            'team' => (new PublicEntryResource($row))->resolve(),
            'event' => (new PublicEventResource($row->event))->resolve(),
            'appearances' => $teams->appearances($row)->map(fn ($e) => [
                'id' => $e->id, 'name' => $e->name, 'event' => (new PublicEventResource($e->event))->resolve(),
            ])->all(),
        ]]);
    }
}
