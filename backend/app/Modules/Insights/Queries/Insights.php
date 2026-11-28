<?php

namespace App\Modules\Insights\Queries;

use App\Core\Tenancy\TenantContext;
use App\Models\User;
use App\Modules\Events\Models\Event;
use App\Modules\Matches\Models\GameMatch;
use App\Modules\Media\Models\MediaItem;
use App\Modules\Notifications\Models\Announcement;
use App\Modules\Organisations\Models\Organisation;
use App\Modules\Predictions\Models\PointsLedgerEntry;
use App\Modules\Predictions\Models\Prediction;
use App\Modules\Teams\Models\EventTeam;
use Illuminate\Support\Collection;

/**
 * Read-only aggregates for dashboards and the profile. Allow-listed because the platform view and a user's own history
 * span organisations. Callers decide who may see which: the platform view is behind EnsurePlatformAdmin, the profile is
 * the signed-in user's own rows only, and the organisation view runs inside the tenant context (no bypass).
 */
final class Insights
{
    public function __construct(private readonly TenantContext $tenant) {}

    private function match(GameMatch $m, Collection $events, Collection $names): array
    {
        return ['id' => $m->id, 'event_id' => $m->event_id, 'event_name' => $events[$m->event_id] ?? '', 'round' => $m->round,
            'team_a' => $names[$m->entry_a_id] ?? 'TBD', 'team_b' => $names[$m->entry_b_id] ?? 'TBD', 'score_a' => $m->score_a, 'score_b' => $m->score_b,
            'scheduled_at' => $m->scheduled_at?->toIso8601String()];
    }

    private function names(Collection $matches): Collection
    {
        $ids = $matches->pluck('entry_a_id')->merge($matches->pluck('entry_b_id'))->filter()->unique()->all();

        return EventTeam::whereIn('id', $ids)->pluck('name', 'id');
    }

    private function activity(): array
    {
        return Announcement::orderByDesc('created_at')->limit(8)->get(['id', 'title', 'body', 'created_at'])
            ->map(fn ($a) => ['id' => $a->id, 'title' => $a->title, 'body' => $a->body, 'created_at' => $a->created_at?->toIso8601String()])->all();
    }

    /** Must run inside the organisation's tenant context. */
    public function organisation(Organisation $org): array
    {
        $events = Event::where('status', '!=', 'archived')->pluck('name', 'id');
        $base = fn () => GameMatch::whereIn('event_id', $events->keys());
        $live = $base()->where('status', GameMatch::LIVE)->limit(6)->get();
        $next = $base()->where('status', GameMatch::UPCOMING)->where('scheduled_at', '>=', now())->orderBy('scheduled_at')->limit(4)->get();
        $names = $this->names($live->merge($next));

        return [
            'org' => ['id' => $org->id, 'name' => $org->name, 'slug' => $org->slug, 'description' => $org->description ?? null],
            'counts' => [
                'events' => $events->count(),
                'teams' => EventTeam::whereIn('event_id', $events->keys())->count(),
                'live' => $base()->where('status', GameMatch::LIVE)->count(),
                'predictions_today' => Prediction::where('created_at', '>=', now()->startOfDay())->count(),
            ],
            'activity' => $this->activity(),
            'live_matches' => $live->map(fn ($m) => $this->match($m, $events, $names))->all(),
            'upcoming_matches' => $next->map(fn ($m) => $this->match($m, $events, $names))->all(),
        ];
    }

    /** Platform administrators only (enforced by the route middleware). */
    public function platform(): array
    {
        return $this->tenant->withoutTenancy('platform overview', function () {
            $events = Event::pluck('name', 'id');
            $live = GameMatch::where('status', GameMatch::LIVE)->limit(6)->get();
            $names = $this->names($live);

            return [
                'organisations' => Organisation::count(),
                'events' => $events->count(),
                'users' => User::count(),
                'live_matches' => GameMatch::where('status', GameMatch::LIVE)->count(),
                'predictions_today' => Prediction::where('created_at', '>=', now()->startOfDay())->count(),
                'total_predictions' => Prediction::count(),
                'media_items' => MediaItem::count(),
                'activity' => Announcement::orderByDesc('created_at')->limit(8)->get(['id', 'title', 'body', 'created_at'])
                    ->map(fn ($a) => ['id' => $a->id, 'title' => $a->title, 'body' => $a->body, 'created_at' => $a->created_at?->toIso8601String()])->all(),
                'live_now' => $live->map(fn ($m) => $this->match($m, $events, $names))->all(),
                'organisation_list' => Organisation::orderBy('name')->limit(500)->get(['id', 'name'])->map(fn ($o) => ['id' => $o->id, 'name' => $o->name])->all(),
                'event_list' => Event::limit(2000)->get(['organisation_id', 'sport_key', 'status'])->map(fn ($e) => ['organisation_id' => $e->getAttribute('organisation_id'), 'sport' => $e->sport_key, 'status' => $e->status])->all(),
                'notification_types' => Announcement::orderByDesc('created_at')->limit(1000)->pluck('type')->all(),
            ];
        });
    }

    /** The signed-in user's own predictions and points, across organisations. */
    public function mine(User $user): array
    {
        return $this->tenant->withoutTenancy('own profile overview', function () use ($user) {
            $preds = Prediction::where('user_id', $user->id)->orderByDesc('created_at')->limit(50)->get();
            $matches = GameMatch::whereIn('id', $preds->pluck('match_id'))->get()->keyBy('id');
            $names = $this->names($matches);

            return [
                'username' => $user->username ?? '',
                'points' => (int) PointsLedgerEntry::where('user_id', $user->id)->sum('points'),
                'history' => $preds->map(function ($p) use ($matches, $names) {
                    $m = $matches[$p->match_id] ?? null;

                    return ['id' => $p->id, 'prediction' => $p->choice, 'created_at' => $p->created_at?->toIso8601String(), 'match' => $m === null ? null : [
                        'id' => $m->id, 'event_id' => $m->event_id, 'result' => $m->outcome, 'status' => $m->status, 'score_a' => $m->score_a, 'score_b' => $m->score_b,
                        'team_a' => ['name' => $names[$m->entry_a_id] ?? 'TBD'], 'team_b' => ['name' => $names[$m->entry_b_id] ?? 'TBD'],
                    ]];
                })->all(),
            ];
        });
    }
}
