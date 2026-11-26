<?php

namespace App\Modules\Matches\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Events\Queries\EventDirectory;
use App\Modules\Matches\Http\Resources\PublicMatchResource;
use App\Modules\Matches\Queries\PublicMatches;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

final class PublicMatchController extends Controller
{
    public function index(Request $request, PublicMatches $matches): JsonResponse
    {
        $status = $request->query('status');

        return PublicMatchResource::collection($matches->recent(in_array($status, ['upcoming', 'live', 'finished'], true) ? $status : null, (int) $request->query('limit', 36)))->response();
    }

    public function forEvent(string $event, EventDirectory $events, PublicMatches $matches): JsonResponse
    {
        $found = Str::isUuid($event) ? $events->publicFind($event) : null;
        abort_if($found === null, 404);

        return PublicMatchResource::collection($matches->forEvent($found))->response();
    }
}
