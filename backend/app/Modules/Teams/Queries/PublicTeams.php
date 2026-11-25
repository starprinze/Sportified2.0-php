<?php

namespace App\Modules\Teams\Queries;

use App\Core\Tenancy\TenantContext;
use App\Modules\Events\Models\Event;
use App\Modules\Teams\Models\EventTeam;
use Illuminate\Support\Collection;

/**
 * Public reads of teams and rosters for ONE event a visitor may open (public or unlisted, via EventDirectory).
 * Allow-listed cross-tenant reader; output goes through PublicEntryResource, which exposes names only.
 */
final class PublicTeams
{
    public function __construct(private readonly TenantContext $tenant) {}

    /** @return Collection<int, EventTeam> active and withdrawn entries (withdrawn stay visible: history is preserved) */
    public function forEvent(Event $event): Collection
    {
        return $this->tenant->withoutTenancy('public event teams', fn () => EventTeam::query()
            ->where('event_id', $event->id)->with(['team', 'roster.player'])->orderBy('name')->get());
    }

    public function find(Event $event, string $entryId): ?EventTeam
    {
        return $this->tenant->withoutTenancy('public team page', fn () => EventTeam::query()
            ->where('event_id', $event->id)->with(['team', 'roster.player'])->whereKey($entryId)->first());
    }

    /** @param array<int,string> $eventIds */
    public function countsByEvent(array $eventIds): array
    {
        return $this->tenant->withoutTenancy('public team counts', fn () => EventTeam::query()
            ->whereIn('event_id', $eventIds)->where('status', 'active')
            ->selectRaw('event_id, COUNT(*) as c')->groupBy('event_id')->pluck('c', 'event_id')->all());
    }

    /** One entry by id, anywhere, only if its event is visible to visitors (public or link-only). */
    public function findVisible(string $entryId): ?EventTeam
    {
        return $this->tenant->withoutTenancy('public team profile', fn () => EventTeam::query()
            ->with(['team', 'roster.player', 'event.organisation:id,name,slug'])->whereKey($entryId)
            ->whereHas('event', fn ($q) => $q->whereIn('visibility', ['public', 'unlisted']))->first());
    }

    /** Other entries of the SAME team identity (never matched by name), in visible events, newest first. */
    public function appearances(EventTeam $entry): Collection
    {
        return $this->tenant->withoutTenancy('public team appearances', fn () => EventTeam::query()
            ->with('event.organisation:id,name,slug')->where('team_id', $entry->team_id)->whereKeyNot($entry->id)
            ->whereHas('event', fn ($q) => $q->whereIn('visibility', ['public', 'unlisted']))->get()
            ->sortByDesc(fn (EventTeam $e) => $e->event->start_date)->values());
    }
}
