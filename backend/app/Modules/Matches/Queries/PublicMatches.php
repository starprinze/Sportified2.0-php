<?php

namespace App\Modules\Matches\Queries;

use App\Core\Tenancy\TenantContext;
use App\Modules\Events\Models\Event;
use App\Modules\Matches\Models\GameMatch;
use Illuminate\Support\Collection;
use Illuminate\Support\Str;

/** Allow-listed cross-tenant reader of matches that belong to events visitors may see. Output: PublicMatchResource. */
final class PublicMatches
{
    public function __construct(private readonly TenantContext $tenant) {}

    public function forEvent(Event $event): Collection
    {
        return $this->tenant->withoutTenancy('public event matches', fn () => GameMatch::query()->with(['entryA', 'entryB'])
            ->where('event_id', $event->id)->orderBy('bracket')->orderBy('round')->orderBy('match_number')->get());
    }

    /** Across all publicly listed events: live first, then soonest upcoming, then latest results. */
    public function recent(?string $status, int $limit): Collection
    {
        return $this->tenant->withoutTenancy('public match directory', fn () => GameMatch::query()->with(['entryA', 'entryB'])
            ->whereHas('event', fn ($q) => $q->where('visibility', 'public')->where('status', '!=', 'archived'))
            ->whereNotNull('entry_a_id')->whereNotNull('entry_b_id')
            ->when($status, fn ($q, $s) => $q->where('status', $s))
            ->orderByRaw("FIELD(status, 'live', 'upcoming', 'finished', 'cancelled')")->orderBy('scheduled_at')->orderByDesc('created_at')
            ->limit(min($limit, 100))->get());
    }

    /** One match, only if its event is visible to visitors (public or link-only). */
    public function findVisible(string $id): ?GameMatch
    {
        return $this->tenant->withoutTenancy('public match lookup', fn () => Str::isUuid($id) ? GameMatch::query()->whereKey($id)
            ->whereHas('event', fn ($q) => $q->whereIn('visibility', ['public', 'unlisted'])->where('status', '!=', 'archived'))->first() : null);
    }
}
