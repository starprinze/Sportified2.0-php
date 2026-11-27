<?php

namespace App\Modules\Media\Queries;

use App\Core\Tenancy\TenantContext;
use App\Modules\Events\Models\Event;
use App\Modules\Media\Models\LiveStream;
use App\Modules\Media\Models\MediaItem;
use Illuminate\Support\Collection;

/** Allow-listed cross-tenant reader of gallery items and ENABLED streams of events visitors may see. */
final class PublicMedia
{
    public function __construct(private readonly TenantContext $tenant) {}

    public function gallery(Event $event, int $limit): Collection
    {
        return $this->tenant->withoutTenancy('public gallery', fn () => MediaItem::where('event_id', $event->id)->orderByDesc('created_at')->orderByDesc('id')->limit(min($limit, 300))->get());
    }

    /** @param list<string> $eventIds @return array<string,int> */
    public function counts(array $eventIds): array
    {
        return $this->tenant->withoutTenancy('public media counts', fn () => MediaItem::query()
            ->whereHas('event', fn ($q) => $q->where('visibility', 'public')->where('status', '!=', 'archived'))
            ->whereIn('event_id', $eventIds)->selectRaw('event_id, COUNT(*) as c')->groupBy('event_id')->pluck('c', 'event_id')->all());
    }

    public function streamsForEvent(Event $event): Collection
    {
        return $this->tenant->withoutTenancy('public streams', fn () => LiveStream::where('event_id', $event->id)->where('is_enabled', true)->get());
    }

    /** @param list<string> $matchIds */
    public function streamsForMatches(array $matchIds): Collection
    {
        return $this->tenant->withoutTenancy('public streams by match', fn () => LiveStream::query()->whereIn('match_id', $matchIds)->where('is_enabled', true)
            ->whereHas('event', fn ($q) => $q->whereIn('visibility', ['public', 'unlisted'])->where('status', '!=', 'archived'))->get());
    }
}
