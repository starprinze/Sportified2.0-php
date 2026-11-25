<?php

namespace App\Modules\Events\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Events\Http\Resources\PublicEventResource;
use App\Modules\Events\Http\Resources\SportResource;
use App\Modules\Events\Models\Sport;
use App\Modules\Events\Queries\EventDirectory;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

/** Public, unauthenticated reads. Everything goes through EventDirectory and the PublicEventResource allow-list. */
final class PublicEventController extends Controller
{
    public function index(Request $request, EventDirectory $events): JsonResponse
    {
        return PublicEventResource::collection($events->publicList($request))->response();
    }

    public function show(string $event, EventDirectory $events): JsonResponse
    {
        $found = Str::isUuid($event) ? $events->publicFind($event) : null;
        abort_if($found === null, 404);

        return (new PublicEventResource($found))->response()->setStatusCode(200);
    }

    public function sports(): JsonResponse
    {
        return SportResource::collection(Sport::query()->where('active', true)->orderBy('name')->get())->response();
    }
}
