<?php

namespace App\Modules\Teams\Actions;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiProblem;
use App\Modules\Events\Models\Event;
use App\Modules\Teams\Models\EventTeam;
use App\Modules\Teams\Models\Team;
use Illuminate\Support\Facades\DB;

/**
 * Enter a team in an event. Teams are NEVER merged because their names match: when an organisation already has a team of
 * that name the caller must choose explicitly, by passing `team` (reuse that identity) or `confirm_new` (a separate one).
 */
final class RegisterEntry
{
    public function __construct(private readonly AuditLogger $audit) {}

    /** @param array{name?: string, team?: ?string, confirm_new?: bool, captain?: ?string, department?: ?string, roster_notes?: ?string, logo_url?: ?string, seed?: ?int} $data */
    public function handle(Event $event, array $data): EventTeam
    {
        if (in_array($event->status, ['completed', 'archived'], true)) {
            throw new ApiProblem(422, 'event_closed', 'Teams cannot be added to a completed or archived event.');
        }

        return DB::transaction(function () use ($event, $data) {
            $team = isset($data['team']) ? Team::findOrFail($data['team']) : $this->newTeam($data);

            if (EventTeam::where('event_id', $event->id)->where('team_id', $team->id)->exists()) {
                throw new ApiProblem(422, 'already_entered', 'That team is already entered in this event.');
            }

            $entry = new EventTeam([
                'name' => $team->name, 'captain' => $data['captain'] ?? null, 'roster_notes' => $data['roster_notes'] ?? null, 'seed' => $data['seed'] ?? null,
            ]);
            $entry->event_id = $event->id;
            $entry->team_id = $team->id;
            $entry->status = 'active';
            $entry->save();
            $this->audit->record('team.entered', $entry, ['event_id' => $event->id, 'team_id' => $team->id]);

            return $entry->setRelation('team', $team);
        });
    }

    private function newTeam(array $data): Team
    {
        $name = trim($data['name']);
        $same = Team::whereRaw('LOWER(name) = ?', [mb_strtolower($name)])->get();

        if ($same->isNotEmpty() && empty($data['confirm_new'])) {
            throw new ApiProblem(409, 'possible_duplicate', 'This organisation already has a team with that name. Choose the existing team, or confirm it is a different one.', [
                'candidates' => $same->map(fn (Team $t) => ['id' => $t->id, 'name' => $t->name, 'department' => $t->department])->values()->all(),
            ]);
        }

        $team = new Team(['name' => $name, 'department' => $data['department'] ?? null, 'logo_url' => $data['logo_url'] ?? null]);
        $team->save();
        $this->audit->record('team.created', $team);

        return $team;
    }
}
