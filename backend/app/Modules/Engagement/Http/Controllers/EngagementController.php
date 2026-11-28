<?php

namespace App\Modules\Engagement\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Engagement\Models\Commentary;
use App\Modules\Engagement\Models\Reaction;
use App\Modules\Engagement\Queries\PublicEngagement;
use App\Modules\Matches\Models\GameMatch;
use App\Modules\Permissions\RoleMatrix;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

final class EngagementController extends Controller
{
    private function row(Commentary $c): array
    {
        return ['id' => $c->id, 'match_id' => $c->match_id, 'event_type' => $c->event_type, 'minute' => $c->minute, 'body' => $c->body, 'created_at' => $c->created_at?->toIso8601String()];
    }

    public function publicCommentary(string $match, PublicEngagement $q): JsonResponse
    {
        $rows = $q->commentary($match);
        abort_if($rows === null, 404);

        return response()->json(['data' => $rows->map(fn ($c) => $this->row($c))->values()]);
    }

    public function publicReactions(string $match, PublicEngagement $q): JsonResponse
    {
        $rows = $q->reactions($match);
        abort_if($rows === null, 404);

        return response()->json(['data' => $rows->map(fn ($r) => ['emoji' => $r->emoji, 'client_id' => $r->client_id])->values()]);
    }

    public function react(Request $request, string $match, PublicEngagement $q): JsonResponse
    {
        $data = $request->validate(['emoji' => ['required', Rule::in(Reaction::EMOJIS)], 'client_id' => ['required', 'string', 'min:8', 'max:64', 'regex:/^[A-Za-z0-9_-]+$/']]);
        abort_unless($q->react($match, $data['emoji'], $data['client_id']), 404);

        return response()->json(['data' => ['ok' => true]], 201);
    }

    public function index(string $match): JsonResponse
    {
        $found = GameMatch::findOrFail($match);

        return response()->json(['data' => Commentary::where('match_id', $found->id)->orderBy('created_at')->orderBy('id')->limit(300)->get()->map(fn ($c) => $this->row($c))]);
    }

    public function store(Request $request, string $match): JsonResponse
    {
        Gate::authorize(RoleMatrix::COMMENTARY_MANAGE);
        $found = GameMatch::findOrFail($match);
        $data = $request->validate(['body' => ['required', 'string', 'max:500'], 'minute' => ['nullable', 'integer', 'min:0', 'max:300'], 'event_type' => ['required', Rule::in(Commentary::TYPES)]]);
        $c = new Commentary(['body' => trim($data['body']), 'minute' => $data['minute'] ?? null]);
        $c->match_id = $found->id;
        $c->event_type = $data['event_type'];
        $c->created_by = $request->user()->id;
        $c->save();

        return response()->json(['data' => $this->row($c->refresh())], 201);
    }

    public function destroy(string $item): JsonResponse
    {
        Gate::authorize(RoleMatrix::COMMENTARY_MANAGE);
        Commentary::findOrFail($item)->delete();

        return response()->json(null, 204);
    }
}
