<?php

namespace App\Modules\Standings\Listeners;

use App\Modules\Events\Models\Event;
use App\Modules\Matches\Events\ResultRecorded;
use App\Modules\Standings\StandingsCalculator;
use App\Modules\Standings\StandingSnapshot;

/** Keeps the standings history: one snapshot after each recorded result or correction. */
final class SnapshotStandings
{
    public function __construct(private readonly StandingsCalculator $calculator) {}

    public function handle(ResultRecorded $e): void
    {
        self::write($this->calculator, Event::findOrFail($e->match->event_id), $e->match->id, $e->correction ? 'correction' : 'result');
    }

    public static function write(StandingsCalculator $calc, Event $event, ?string $matchId, string $cause): StandingSnapshot
    {
        $s = new StandingSnapshot;
        $s->event_id = $event->id;
        $s->match_id = $matchId;
        $s->cause = $cause;
        $s->rows = $calc->forEvent($event);
        $s->save();

        return $s;
    }
}
