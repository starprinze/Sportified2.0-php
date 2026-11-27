<?php

namespace App\Modules\Notifications\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Events\Queries\EventDirectory;
use App\Modules\Notifications\Models\EventFollow;
use App\Modules\Notifications\Models\NotificationPreference;
use App\Modules\Notifications\Queries\Inbox;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Str;

/** The signed-in user's own notifications, preferences and follows. The user is always the session user. */
final class InboxController extends Controller
{
    public function __construct(private readonly Inbox $inbox) {}

    public function index(Request $request): JsonResponse
    {
        return response()->json(['data' => $this->inbox->list($request->user(), (int) $request->query('limit', 30), $request->boolean('unread'))->values()]);
    }

    public function unreadCount(Request $request): JsonResponse
    {
        return response()->json(['data' => ['count' => $this->inbox->unreadCount($request->user())]]);
    }

    public function markRead(Request $request): JsonResponse
    {
        $d = $request->validate(['ids' => ['required', 'array', 'max:200'], 'ids.*' => ['uuid']]);

        return response()->json(['data' => ['marked' => $this->inbox->markRead($request->user(), $d['ids'])]]);
    }

    public function markAllRead(Request $request): JsonResponse
    {
        return response()->json(['data' => ['marked' => $this->inbox->markAllRead($request->user())]]);
    }

    private function prefs(Request $request): array
    {
        $p = NotificationPreference::where('user_id', $request->user()->id)->first();

        return ['data' => ['in_app' => $p?->in_app ?? true, 'email' => $p?->email ?? false, 'muted_types' => $p?->muted_types ?? []]];
    }

    public function preferences(Request $request): JsonResponse
    {
        return response()->json($this->prefs($request));
    }

    public function updatePreferences(Request $request): JsonResponse
    {
        $d = $request->validate([
            'in_app' => ['sometimes', 'boolean'], 'email' => ['sometimes', 'boolean'],
            'muted_types' => ['sometimes', 'array'], 'muted_types.*' => ['in:announcement,reminder,result'],
        ]);
        $p = NotificationPreference::where('user_id', $request->user()->id)->first() ?? new NotificationPreference;
        $p->user_id = $request->user()->id;
        foreach ($d as $k => $v) {
            $p->{$k} = $k === 'muted_types' ? array_values(array_unique($v)) : $v;
        }
        $p->save();

        return response()->json($this->prefs($request));
    }

    public function follows(Request $request): JsonResponse
    {
        return response()->json(['data' => EventFollow::where('user_id', $request->user()->id)->pluck('event_id')]);
    }

    public function follow(Request $request, string $event, EventDirectory $events): JsonResponse
    {
        abort_unless(Str::isUuid($event) && $events->publicFind($event) !== null, 404);
        EventFollow::follow($request->user()->id, $event);

        return response()->json(['data' => ['following' => true]]);
    }

    public function unfollow(Request $request, string $event): Response
    {
        EventFollow::where('user_id', $request->user()->id)->where('event_id', $event)->delete();

        return response()->noContent();
    }
}
