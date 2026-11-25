<?php

namespace App\Modules\Events\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Events\Queries\EventDirectory;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

/** Tells the UI whether to show management controls for an event. The write endpoints still enforce the real check. */
final class EventAbilitiesController extends Controller
{
    public function __invoke(Request $request, string $event, EventDirectory $events): JsonResponse
    {
        $found = Str::isUuid($event) ? $events->locate($event) : null;
        $manage = $found !== null && $events->canManage($request->user(), $found);

        return response()->json(['data' => ['manage' => $manage]]);
    }
}
