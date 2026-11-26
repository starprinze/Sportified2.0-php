<?php

namespace App\Modules\Predictions\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Events\Models\Event;
use App\Modules\Events\Queries\EventDirectory;
use App\Modules\Predictions\Leaderboard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

final class LeaderboardController extends Controller
{
    public function __construct(private readonly Leaderboard $board) {}

    public function publicShow(Request $request, string $event, EventDirectory $events): JsonResponse
    {
        $found = Str::isUuid($event) ? $events->publicFind($event) : null;
        abort_if($found === null, 404);

        return response()->json(['data' => $events->asTenant($found, fn () => $this->board->forEvent($found, min((int) $request->query('limit', 100), 200)))]);
    }

    public function show(Request $request, string $event): JsonResponse
    {
        return response()->json(['data' => $this->board->forEvent(Event::findOrFail($event), min((int) $request->query('limit', 100), 200))]);
    }
}
