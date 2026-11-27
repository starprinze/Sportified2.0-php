<?php

namespace App\Modules\Notifications\Http\Controllers;

use App\Core\Audit\AuditLogger;
use App\Http\Controllers\Controller;
use App\Modules\Events\Models\Event;
use App\Modules\Notifications\Actions\PublishAnnouncement;
use App\Modules\Notifications\Models\Announcement;
use App\Modules\Permissions\RoleMatrix;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

/** An organisation's announcements. Members read; `notifications.publish` writes. */
final class AnnouncementController extends Controller
{
    private function dto(Announcement $a): array
    {
        return ['id' => $a->id, 'type' => $a->type, 'title' => $a->title, 'body' => $a->body, 'event_id' => $a->event_id, 'created_at' => $a->created_at?->toIso8601String()];
    }

    public function index(): JsonResponse
    {
        return response()->json(['data' => Announcement::orderByDesc('created_at')->limit(100)->get()->map(fn ($a) => $this->dto($a))]);
    }

    public function store(Request $request, PublishAnnouncement $publish): JsonResponse
    {
        Gate::authorize(RoleMatrix::NOTIFICATIONS_PUBLISH);
        $d = $request->validate([
            'type' => ['required', 'in:'.implode(',', Announcement::TYPES)], 'title' => ['required', 'string', 'min:1', 'max:150'],
            'body' => ['nullable', 'string', 'max:2000'], 'event_id' => ['nullable', 'uuid'],
        ]);
        $event = isset($d['event_id']) ? (Event::find($d['event_id']) ?? throw ValidationException::withMessages(['event_id' => 'Unknown event.'])) : null; // tenant-scoped: another organisation's event is invalid input

        return response()->json(['data' => $this->dto($publish->handle($d['type'], $d['title'], $d['body'] ?? null, $event, $request->user()->id))], 201);
    }

    public function destroy(string $announcement, AuditLogger $audit): Response
    {
        Gate::authorize(RoleMatrix::NOTIFICATIONS_PUBLISH);
        $a = Announcement::findOrFail($announcement);
        $audit->record('announcement.deleted', $a);
        $a->delete();

        return response()->noContent();
    }

    /** Remove every announcement of this organisation. Requires an explicit confirmation. */
    public function clear(Request $request, AuditLogger $audit): Response
    {
        Gate::authorize(RoleMatrix::NOTIFICATIONS_PUBLISH);
        $request->validate(['confirm' => ['required', 'accepted']]);
        $n = Announcement::query()->count();
        Announcement::query()->each(fn ($a) => $a->delete());
        $audit->record('announcement.cleared', null, ['count' => $n]);

        return response()->noContent();
    }
}
