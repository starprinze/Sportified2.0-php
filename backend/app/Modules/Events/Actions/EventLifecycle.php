<?php

namespace App\Modules\Events\Actions;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiProblem;
use App\Modules\Events\Models\Event;
use Illuminate\Support\Str;

/** Every change to an event's status, visibility, slug or existence goes through here (audited, rules in one place). */
final class EventLifecycle
{
    public function __construct(private readonly AuditLogger $audit) {}

    public static function slugFor(string $name): string
    {
        $base = Str::limit(Str::slug($name), 80, '') ?: 'event';
        $slug = $base;
        for ($i = 2; Event::withTrashed()->where('slug', $slug)->exists(); $i++) {
            $slug = $base.'-'.$i;
        }

        return $slug;
    }

    public function create(array $data, ?string $status = null, ?string $visibility = null): Event
    {
        $event = new Event($data);
        $event->slug = self::slugFor($data['name']);
        $event->status = $status ?? 'upcoming';
        $event->visibility = 'draft';
        $event->save();
        $this->audit->record('event.created', $event);

        if ($visibility && $visibility !== 'draft') {
            $this->setVisibility($event, $visibility);
        }

        return $event;
    }

    public function setStatus(Event $event, string $status): Event
    {
        if ($event->status === $status) {
            return $event;
        }
        $from = $event->status;
        $event->status = $status;
        $event->save(); // an archived event drops out of the public directory (its page stays reachable by link)
        $this->audit->record('event.status_changed', $event, ['from' => $from, 'to' => $status]);

        return $event;
    }

    /** draft = organisation only | public = listed | unlisted = reachable by link only. */
    public function setVisibility(Event $event, string $visibility): Event
    {
        if ($visibility !== 'draft' && $event->status === 'archived') {
            throw new ApiProblem(422, 'event_archived', 'Restore an archived event before publishing it.');
        }
        $from = $event->visibility;
        $event->visibility = $visibility;
        if ($visibility !== 'draft' && $event->published_at === null) {
            $event->published_at = now();
        }
        $event->save();
        $this->audit->record('event.visibility_changed', $event, ['from' => $from, 'to' => $visibility]);

        return $event;
    }

    /** Tournament history is never destroyed: only an event that has not started and has no recorded activity can go. */
    public function delete(Event $event): void
    {
        if ($this->hasHistory($event)) {
            throw new ApiProblem(422, 'event_has_history', 'This event has history (it started or has recorded activity). Archive it instead.');
        }
        $this->audit->record('event.deleted', $event, ['name' => $event->name]);
        $event->delete();
    }

    /** Later stages add teams, matches, predictions and media here. */
    public function hasHistory(Event $event): bool
    {
        return in_array($event->status, ['ongoing', 'completed'], true);
    }
}
