<?php

namespace App\Modules\Teams\Actions;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiProblem;
use App\Modules\Teams\Models\EventTeam;
use App\Modules\Teams\Models\Player;
use App\Modules\Teams\Models\RosterEntry;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;

/** Roster changes for one event entry. Players are identities within the organisation; names alone never merge two people. */
final class ManageRoster
{
    public function __construct(private readonly AuditLogger $audit) {}

    /** @param array{name?: string, player?: ?string, confirm_new?: bool, jersey_number?: ?int, position?: ?string, photo_url?: ?string, is_captain?: bool} $data */
    public function add(EventTeam $entry, array $data): RosterEntry
    {
        $this->assertOpen($entry);

        return $this->guard(fn () => DB::transaction(function () use ($entry, $data) {
            $player = isset($data['player']) ? Player::findOrFail($data['player']) : $this->newPlayer($data);

            if (RosterEntry::where('event_id', $entry->event_id)->where('player_id', $player->id)->exists()) {
                throw new ApiProblem(422, 'player_already_rostered', 'That player is already on a team in this event. Transfer them instead.');
            }
            $row = new RosterEntry(['jersey_number' => $data['jersey_number'] ?? null, 'position' => $data['position'] ?? null, 'is_captain' => (bool) ($data['is_captain'] ?? false)]);
            $row->event_id = $entry->event_id;
            $row->event_team_id = $entry->id;
            $row->player_id = $player->id;
            $row->save();
            $this->singleCaptain($row);
            $this->audit->record('roster.added', $row, ['event_team_id' => $entry->id, 'player_id' => $player->id]);

            return $row->setRelation('player', $player);
        }));
    }

    /** @param array{name?: string, jersey_number?: ?int, position?: ?string, photo_url?: ?string, is_captain?: bool} $patch */
    public function update(RosterEntry $row, array $patch): RosterEntry
    {
        return $this->guard(fn () => DB::transaction(function () use ($row, $patch) {
            $row->update(array_intersect_key($patch, array_flip(['jersey_number', 'position', 'is_captain'])));
            $player = $row->player;
            $player->update(array_intersect_key($patch, array_flip(['name', 'photo_url'])));
            $this->singleCaptain($row);
            $this->audit->record('roster.updated', $row, ['fields' => array_keys($patch)]);

            return $row->refresh()->setRelation('player', $player->refresh());
        }));
    }

    /** Move a player to another team entry of the SAME event (the other entry is looked up inside the tenant). */
    public function transfer(RosterEntry $row, EventTeam $to): RosterEntry
    {
        if ($to->event_id !== $row->event_id) {
            throw new ApiProblem(422, 'different_event', 'A player can only be transferred between teams of the same event.');
        }
        $this->assertOpen($to);
        $from = $row->event_team_id;

        return $this->guard(function () use ($row, $to, $from) {
            $row->event_team_id = $to->id;
            $row->is_captain = false;
            $row->save();
            $this->audit->record('roster.transferred', $row, ['from' => $from, 'to' => $to->id]);

            return $row;
        });
    }

    public function remove(RosterEntry $row): void
    {
        $this->audit->record('roster.removed', $row, ['event_team_id' => $row->event_team_id, 'player_id' => $row->player_id]);
        $row->delete(); // the person (Player identity) stays for other events and for history
    }

    private function newPlayer(array $data): Player
    {
        $name = trim($data['name']);
        $same = Player::whereRaw('LOWER(name) = ?', [mb_strtolower($name)])->get();
        if ($same->isNotEmpty() && empty($data['confirm_new'])) {
            throw new ApiProblem(409, 'possible_duplicate', 'This organisation already has a player with that name. Choose the existing player, or confirm it is a different person.', [
                'candidates' => $same->map(fn (Player $p) => ['id' => $p->id, 'name' => $p->name])->values()->all(),
            ]);
        }
        $player = new Player(['name' => $name, 'photo_url' => $data['photo_url'] ?? null]);
        $player->save();

        return $player;
    }

    private function singleCaptain(RosterEntry $row): void
    {
        if ($row->is_captain) {
            RosterEntry::where('event_team_id', $row->event_team_id)->whereKeyNot($row->id)->where('is_captain', true)->update(['is_captain' => false]);
        }
    }

    private function assertOpen(EventTeam $entry): void
    {
        if ($entry->status !== 'active') {
            throw new ApiProblem(422, 'entry_withdrawn', 'This team has withdrawn from the event.');
        }
    }

    private function guard(\Closure $work): mixed
    {
        try {
            return $work();
        } catch (QueryException $e) {
            if (str_contains($e->getMessage(), 'roster_entries_event_team_id_jersey_number_unique')) {
                throw new ApiProblem(422, 'jersey_taken', 'That jersey number is already used in this roster.');
            }
            throw $e;
        }
    }
}
