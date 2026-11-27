<?php

namespace App\Modules\Notifications\Listeners;

use App\Modules\Events\Models\Event;
use App\Modules\Matches\Events\ResultRecorded;
use App\Modules\Notifications\Actions\PublishAnnouncement;

/** A first result (not a correction) is announced to the event's followers and organisation members. */
final class AnnounceResult
{
    public function __construct(private readonly PublishAnnouncement $publish) {}

    public function handle(ResultRecorded $e): void
    {
        if ($e->correction) {
            return;
        }
        $m = $e->match->load(['entryA', 'entryB']);
        $event = Event::find($m->event_id);
        $this->publish->handle('result', 'Full time: '.$m->entryA?->name.' '.$m->score_a.'–'.$m->score_b.' '.$m->entryB?->name, $event?->name, $event, null);
    }
}
