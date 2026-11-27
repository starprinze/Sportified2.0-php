<?php

namespace App\Modules\Media\Http\Controllers;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiProblem;
use App\Http\Controllers\Controller;
use App\Modules\Events\Models\Event;
use App\Modules\Events\Queries\EventDirectory;
use App\Modules\Media\Models\MediaItem;
use App\Modules\Media\Queries\PublicMedia;
use App\Modules\Media\Services\Cloudinary;
use App\Modules\Permissions\RoleMatrix;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Str;

/** Event galleries. Uploads go browser -> Cloudinary with a server signature; the server then verifies and records them. */
final class MediaController extends Controller
{
    public function __construct(private readonly Cloudinary $cloudinary, private readonly AuditLogger $audit) {}

    private function dto(MediaItem $m): array
    {
        return ['id' => $m->id, 'event_id' => $m->event_id, 'kind' => $m->kind, 'media_type' => $m->kind, 'url' => $m->url, 'thumbnail_url' => $m->thumbnail_url,
            'caption' => $m->caption, 'width' => $m->width, 'height' => $m->height, 'cloudinary_public_id' => $m->public_id, 'created_at' => $m->created_at?->toIso8601String()];
    }

    // ---- public ----------------------------------------------------------------------------------------------

    public function publicIndex(Request $request, string $event, EventDirectory $events, PublicMedia $media): JsonResponse
    {
        $found = Str::isUuid($event) ? $events->publicFind($event) : null;
        abort_if($found === null, 404);

        return response()->json(['data' => $media->gallery($found, (int) $request->query('limit', 200))->map(fn ($m) => $this->dto($m))->values()]);
    }

    public function publicCounts(Request $request, PublicMedia $media): JsonResponse
    {
        $ids = array_values(array_filter(array_slice(explode(',', (string) $request->query('events', '')), 0, 100), fn ($i) => Str::isUuid($i)));

        return response()->json(['data' => $media->counts($ids)]);
    }

    // ---- organisation ----------------------------------------------------------------------------------------

    public function index(string $event): JsonResponse
    {
        $found = Event::findOrFail($event);

        return response()->json(['data' => MediaItem::where('event_id', $found->id)->orderByDesc('created_at')->orderByDesc('id')->limit(300)->get()->map(fn ($m) => $this->dto($m))]);
    }

    /** A short-lived signature for ONE upload into this event's folder. */
    public function ticket(Request $request, string $event): JsonResponse
    {
        Gate::authorize(RoleMatrix::MEDIA_MANAGE);
        $found = Event::findOrFail($event);
        $kind = $request->validate(['kind' => ['sometimes', 'in:image,video']])['kind'] ?? 'image';

        return response()->json(['data' => $this->cloudinary->uploadTicket($this->cloudinary->folderFor($found), $kind)]);
    }

    /** Record an upload the browser made. Nothing client-supplied is trusted: folder, host and cloud are re-checked. */
    public function store(Request $request, string $event): JsonResponse
    {
        Gate::authorize(RoleMatrix::MEDIA_MANAGE);
        $found = Event::findOrFail($event);
        $d = $request->validate([
            'kind' => ['required', 'in:image,video'], 'public_id' => ['required', 'string', 'max:300'], 'url' => ['required', 'url:https', 'max:600'],
            'thumbnail_url' => ['nullable', 'url:https', 'max:600'], 'caption' => ['nullable', 'string', 'max:300'],
            'width' => ['nullable', 'integer', 'min:1', 'max:20000'], 'height' => ['nullable', 'integer', 'min:1', 'max:20000'],
        ]);
        $folder = $this->cloudinary->folderFor($found);
        if (! str_starts_with($d['public_id'], $folder.'/') || str_contains($d['public_id'], '..')) {
            throw new ApiProblem(422, 'invalid_upload', 'That file was not uploaded to this event.');
        }
        foreach (array_filter([$d['url'], $d['thumbnail_url'] ?? null]) as $u) {
            if (! $this->cloudinary->ownsUrl($u, $d['public_id'])) {
                throw new ApiProblem(422, 'invalid_upload', 'The media address is not one of this service\'s uploads.');
            }
        }
        if (MediaItem::where('public_id', $d['public_id'])->exists()) {
            throw new ApiProblem(422, 'already_registered', 'This upload is already in a gallery.');
        }
        $m = new MediaItem(['caption' => $d['caption'] ?? null]);
        $m->event_id = $found->id;
        $m->kind = $d['kind'];
        $m->public_id = $d['public_id'];
        $m->url = $d['url'];
        $m->thumbnail_url = $d['thumbnail_url'] ?? null;
        $m->width = $d['width'] ?? null;
        $m->height = $d['height'] ?? null;
        $m->created_by = $request->user()->id;
        $m->save();
        $this->audit->record('media.added', $m, ['event_id' => $found->id, 'kind' => $m->kind]);

        return response()->json(['data' => $this->dto($m)], 201);
    }

    public function update(Request $request, string $media): JsonResponse
    {
        Gate::authorize(RoleMatrix::MEDIA_MANAGE);
        $m = MediaItem::findOrFail($media);
        $m->update($request->validate(['caption' => ['present', 'nullable', 'string', 'max:300']]));

        return response()->json(['data' => $this->dto($m)]);
    }

    public function destroy(string $media): Response
    {
        Gate::authorize(RoleMatrix::MEDIA_MANAGE);
        $m = MediaItem::findOrFail($media);
        $remote = $this->cloudinary->destroy($m->public_id, $m->kind);
        $this->audit->record('media.removed', $m, ['remote_deleted' => $remote]);
        $m->delete();

        return response()->noContent();
    }
}
