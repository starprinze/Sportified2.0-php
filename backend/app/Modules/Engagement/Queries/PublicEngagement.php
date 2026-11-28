<?php

namespace App\Modules\Engagement\Queries;

use App\Core\Tenancy\TenantContext;
use App\Modules\Engagement\Models\Commentary;
use App\Modules\Engagement\Models\Reaction;
use App\Modules\Matches\Queries\PublicMatches;
use Illuminate\Support\Collection;

/** Allow-listed reader/writer for visitors: commentary and reactions of a match whose event visitors may see. */
final class PublicEngagement
{
    public function __construct(private readonly TenantContext $tenant, private readonly PublicMatches $matches) {}

    public function commentary(string $matchId): ?Collection
    {
        if ($this->matches->findVisible($matchId) === null) {
            return null;
        }

        return $this->tenant->withoutTenancy('public commentary', fn () => Commentary::where('match_id', $matchId)->orderBy('created_at')->orderBy('id')->limit(300)->get());
    }

    public function reactions(string $matchId): ?Collection
    {
        if ($this->matches->findVisible($matchId) === null) {
            return null;
        }

        return $this->tenant->withoutTenancy('public reactions', fn () => Reaction::where('match_id', $matchId)->get(['emoji', 'client_id']));
    }

    /** Idempotent: the same browser reacting twice with the same emoji is a no-op. Returns false when the match is not visible. */
    public function react(string $matchId, string $emoji, string $clientId): bool
    {
        $match = $this->matches->findVisible($matchId);
        if ($match === null) {
            return false;
        }
        $this->tenant->runAs((string) $match->getAttribute('organisation_id'), function () use ($match, $emoji, $clientId) {
            if (! Reaction::where('match_id', $match->id)->where('client_id', $clientId)->where('emoji', $emoji)->exists()) {
                $r = new Reaction;
                $r->match_id = $match->id;
                $r->emoji = $emoji;
                $r->client_id = $clientId;
                $r->save();
            }
        });

        return true;
    }
}
