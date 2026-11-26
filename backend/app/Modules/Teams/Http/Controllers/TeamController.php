<?php

namespace App\Modules\Teams\Http\Controllers;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiProblem;
use App\Http\Controllers\Controller;
use App\Modules\Events\Models\Event;
use App\Modules\Matches\Models\GameMatch;
use App\Modules\Permissions\RoleMatrix;
use App\Modules\Teams\Actions\ManageRoster;
use App\Modules\Teams\Actions\RegisterEntry;
use App\Modules\Teams\Http\Resources\EntryResource;
use App\Modules\Teams\Http\Resources\RosterResource;
use App\Modules\Teams\Models\EventTeam;
use App\Modules\Teams\Models\Player;
use App\Modules\Teams\Models\RosterEntry;
use App\Modules\Teams\Models\Team;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;

/** Teams, event entries, players and rosters of the current organisation. Members read; `teams.manage` writes. */
final class TeamController extends Controller
{
    public function __construct(private readonly RegisterEntry $register, private readonly ManageRoster $roster, private readonly AuditLogger $audit) {}

    public function teams(): JsonResponse
    {
        return response()->json(['data' => Team::orderBy('name')->get()->map(fn (Team $t) => [
            'id' => $t->id, 'name' => $t->name, 'department' => $t->department, 'logo_url' => $t->logo_url,
        ])]);
    }

    public function updateTeam(Request $request, string $team): JsonResponse
    {
        Gate::authorize(RoleMatrix::TEAMS_MANAGE);
        $model = Team::findOrFail($team);
        $model->update($request->validate([
            'name' => ['sometimes', 'string', 'min:1', 'max:120'], 'department' => ['sometimes', 'nullable', 'string', 'max:120'],
            'logo_url' => ['sometimes', 'nullable', 'url:https', 'max:500'],
        ]));
        $this->audit->record('team.updated', $model);

        return response()->json(['data' => ['id' => $model->id, 'name' => $model->name, 'department' => $model->department, 'logo_url' => $model->logo_url]]);
    }

    public function players(): JsonResponse
    {
        return response()->json(['data' => Player::orderBy('name')->get()->map(fn (Player $p) => ['id' => $p->id, 'name' => $p->name, 'photo_url' => $p->photo_url])]);
    }

    public function entries(string $event): JsonResponse
    {
        $found = Event::findOrFail($event);

        return EntryResource::collection(EventTeam::where('event_id', $found->id)->with('team')->withCount('roster')->orderBy('name')->get())->response();
    }

    public function storeEntry(Request $request, string $event): JsonResponse
    {
        Gate::authorize(RoleMatrix::TEAMS_MANAGE);
        $found = Event::findOrFail($event);
        $data = $request->validate([
            'name' => ['required_without:team', 'string', 'min:1', 'max:120'], 'team' => ['nullable', 'uuid'], 'confirm_new' => ['sometimes', 'boolean'],
            'captain' => ['nullable', 'string', 'max:120'], 'department' => ['nullable', 'string', 'max:120'], 'roster_notes' => ['nullable', 'string', 'max:2000'],
            'logo_url' => ['nullable', 'url:https', 'max:500'], 'seed' => ['nullable', 'integer', 'min:1', 'max:999'],
        ]);
        $entry = $this->register->handle($found, $data);

        return (new EntryResource($entry))->response()->setStatusCode(201);
    }

    public function updateEntry(Request $request, string $entry): JsonResponse
    {
        Gate::authorize(RoleMatrix::TEAMS_MANAGE);
        $model = EventTeam::findOrFail($entry);
        $model->update($request->validate([
            'name' => ['sometimes', 'string', 'min:1', 'max:120'], 'captain' => ['sometimes', 'nullable', 'string', 'max:120'],
            'roster_notes' => ['sometimes', 'nullable', 'string', 'max:2000'], 'seed' => ['sometimes', 'nullable', 'integer', 'min:1', 'max:999'],
        ]));
        $this->audit->record('team.entry_updated', $model);

        return (new EntryResource($model->load('team')))->response()->setStatusCode(200);
    }

    /** Withdrawing keeps the entry (and any results) for history; it only stops new roster changes. */
    public function setEntryStatus(Request $request, string $entry): JsonResponse
    {
        Gate::authorize(RoleMatrix::TEAMS_MANAGE);
        $model = EventTeam::findOrFail($entry);
        $model->status = $request->validate(['status' => ['required', 'in:active,withdrawn']])['status'];
        $model->save();
        $this->audit->record('team.entry_status', $model, ['status' => $model->status]);

        return (new EntryResource($model->load('team')))->response()->setStatusCode(200);
    }

    public function destroyEntry(string $entry): Response
    {
        Gate::authorize(RoleMatrix::TEAMS_MANAGE);
        $model = EventTeam::findOrFail($entry);
        // Before the event starts an entry (and its roster) can be discarded; afterwards it must be withdrawn so history stays.
        if ($model->event->status !== 'upcoming') {
            throw new ApiProblem(422, 'entry_locked', 'The event has started. Withdraw the team instead of deleting it, to keep its history.');
        }
        if (GameMatch::where('entry_a_id', $model->id)->orWhere('entry_b_id', $model->id)->exists()) {
            throw new ApiProblem(422, 'entry_has_matches', 'This team has fixtures. Withdraw it instead of deleting it.');
        }
        $this->audit->record('team.entry_removed', $model);
        $model->delete();

        return response()->noContent();
    }

    public function roster(string $entry): JsonResponse
    {
        $model = EventTeam::findOrFail($entry);

        return RosterResource::collection($model->roster()->with('player')->orderBy('jersey_number')->get())->response();
    }

    public function addPlayer(Request $request, string $entry): JsonResponse
    {
        Gate::authorize(RoleMatrix::TEAMS_MANAGE);
        $model = EventTeam::findOrFail($entry);
        $data = $request->validate([
            'name' => ['required_without:player', 'string', 'min:1', 'max:120'], 'player' => ['nullable', 'uuid'], 'confirm_new' => ['sometimes', 'boolean'],
            'jersey_number' => ['nullable', 'integer', 'min:0', 'max:999'], 'position' => ['nullable', 'string', 'max:40'],
            'photo_url' => ['nullable', 'url:https', 'max:500'], 'is_captain' => ['sometimes', 'boolean'],
        ]);

        return (new RosterResource($this->roster->add($model, $data)))->response()->setStatusCode(201);
    }

    public function updatePlayer(Request $request, string $row): JsonResponse
    {
        Gate::authorize(RoleMatrix::TEAMS_MANAGE);
        $model = RosterEntry::with('player')->findOrFail($row);
        $patch = $request->validate([
            'name' => ['sometimes', 'string', 'min:1', 'max:120'], 'jersey_number' => ['sometimes', 'nullable', 'integer', 'min:0', 'max:999'],
            'position' => ['sometimes', 'nullable', 'string', 'max:40'], 'photo_url' => ['sometimes', 'nullable', 'url:https', 'max:500'], 'is_captain' => ['sometimes', 'boolean'],
        ]);

        return (new RosterResource($this->roster->update($model, $patch)))->response()->setStatusCode(200);
    }

    public function transferPlayer(Request $request, string $row): JsonResponse
    {
        Gate::authorize(RoleMatrix::TEAMS_MANAGE);
        $model = RosterEntry::with('player')->findOrFail($row);
        $to = EventTeam::findOrFail($request->validate(['to' => ['required', 'uuid']])['to']);

        return (new RosterResource($this->roster->transfer($model, $to)))->response()->setStatusCode(200);
    }

    public function removePlayer(string $row): Response
    {
        Gate::authorize(RoleMatrix::TEAMS_MANAGE);
        $this->roster->remove(RosterEntry::findOrFail($row));

        return response()->noContent();
    }
}
