<?php

namespace App\Modules\Media\Http\Controllers;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiProblem;
use App\Http\Controllers\Controller;
use App\Modules\Events\Models\Event;
use App\Modules\Events\Queries\EventDirectory;
use App\Modules\Matches\Models\GameMatch;
use App\Modules\Media\Models\LiveStream;
use App\Modules\Media\Queries\PublicMedia;
use App\Modules\Media\Services\YouTubeUrl;
use App\Modules\Permissions\RoleMatrix;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Stream RECORDS: one YouTube video id per match, with a status an organiser sets by hand. Sportified embeds a video that was
 * already started on YouTube; it does not create broadcasts, read YouTube, or change status by itself.
 */
final class StreamController extends Controller
{
    private function dto(LiveStream $s): array
    {
        return ['id' => $s->id, 'match_id' => $s->match_id, 'event_id' => $s->event_id, 'youtube_video_id' => $s->youtube_video_id,
            'youtube_url' => $s->youtube_url, 'status' => $s->status, 'is_enabled' => $s->is_enabled, 'updated_at' => $s->token()];
    }

    // ---- public: enabled streams of visible events only --------------------------------------------------------

    public function publicForEvent(string $event, EventDirectory $events, PublicMedia $media): JsonResponse
    {
        $found = Str::isUuid($event) ? $events->publicFind($event) : null;
        abort_if($found === null, 404);

        return response()->json(['data' => $media->streamsForEvent($found)->map(fn ($s) => $this->dto($s))->values()]);
    }

    public function publicForMatches(Request $request, PublicMedia $media): JsonResponse
    {
        $ids = array_values(array_filter(array_slice(explode(',', (string) $request->query('matches', '')), 0, 100), fn ($i) => Str::isUuid($i)));

        return response()->json(['data' => $ids === [] ? [] : $media->streamsForMatches($ids)->map(fn ($s) => $this->dto($s))->values()]);
    }

    // ---- organisation ------------------------------------------------------------------------------------------

    public function index(string $event): JsonResponse
    {
        $found = Event::findOrFail($event);

        return response()->json(['data' => LiveStream::where('event_id', $found->id)->get()->map(fn ($s) => $this->dto($s))]);
    }

    public function show(string $match): JsonResponse
    {
        $m = GameMatch::findOrFail($match);
        $s = LiveStream::where('match_id', $m->id)->first();

        return response()->json(['data' => $s ? $this->dto($s) : null]);
    }

    /** Create or update the stream for a match. Updates need `expected` (the last token seen) or fail with 409. */
    public function save(Request $request, string $match): JsonResponse
    {
        Gate::authorize(RoleMatrix::MEDIA_MANAGE);
        $m = GameMatch::findOrFail($match);
        $d = $request->validate([
            'url' => ['required', 'string', 'max:300'], 'status' => ['required', 'in:'.implode(',', LiveStream::STATUSES)],
            'is_enabled' => ['required', 'boolean'], 'expected' => ['nullable', 'string', 'max:40'],
        ]);
        $yt = YouTubeUrl::parse($d['url']) ?? throw ValidationException::withMessages(['url' => 'Enter a valid YouTube link (watch, youtu.be, live, embed or shorts).']);

        return DB::transaction(function () use ($m, $d, $yt, $request) {
            $s = LiveStream::where('match_id', $m->id)->lockForUpdate()->first();
            if ($s === null) {
                if (isset($d['expected'])) {
                    throw new ApiProblem(404, 'not_found', 'This stream was already removed.');
                }
                $s = new LiveStream;
                $s->match_id = $m->id;
                $s->event_id = $m->event_id;         // derived from the match, never from the client
                $s->created_by = $request->user()->id;
            } else {
                if (! isset($d['expected']) || ! Carbon::parse($d['expected'])->equalTo($s->updated_at)) {
                    throw new ApiProblem(409, 'conflict', 'Someone else changed this stream. Reload it and try again.');
                }
            }
            $s->youtube_video_id = $yt['id'];
            $s->youtube_url = $yt['url'];
            $s->status = $d['status'];
            $s->is_enabled = $d['is_enabled'];
            $s->updated_at = now();
            $s->save();
            app(AuditLogger::class)->record('stream.saved', $s, ['match_id' => $m->id, 'status' => $s->status, 'enabled' => $s->is_enabled]);

            return response()->json(['data' => $this->dto($s->refresh())]);
        });
    }

    /** Removes the association only: the match, score and event are untouched. */
    public function destroy(string $stream): Response
    {
        Gate::authorize(RoleMatrix::MEDIA_MANAGE);
        $s = LiveStream::findOrFail($stream);
        app(AuditLogger::class)->record('stream.removed', $s, ['match_id' => $s->match_id]);
        $s->delete();

        return response()->noContent();
    }
}
