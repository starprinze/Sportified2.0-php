<?php

namespace App\Modules\Events\Queries;

use App\Core\Tenancy\TenantContext;
use App\Models\User;
use App\Modules\Events\Models\Event;
use App\Modules\Organisations\Models\Membership;
use App\Modules\Permissions\OrganisationRoles;
use App\Modules\Permissions\RoleMatrix;
use App\Modules\Teams\Queries\PublicTeams;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Http\Request;

/**
 * The ONLY place that reads events across organisations (hence the allow-listed withoutTenancy calls):
 *  - the public directory and public event pages (visibility rules applied here, output through PublicEventResource);
 *  - platform-wide listings for Super Admins;
 *  - locating an event by id so abilities can be decided for the caller.
 */
final class EventDirectory
{
    public function __construct(private readonly TenantContext $tenant) {}

    /** Public, listed events (not draft, not unlisted, not archived), soonest/newest first. */
    public function publicList(Request $request): LengthAwarePaginator
    {
        $page = $this->tenant->withoutTenancy('public event directory', fn () => Event::query()->with(['organisation:id,name,slug'])
            ->where('visibility', 'public')->where('status', '!=', 'archived')
            ->when($request->query('sport'), fn ($q, $v) => $q->where('sport_key', (string) $v))
            ->when($request->query('status'), fn ($q, $v) => $q->where('status', (string) $v))
            ->orderByDesc('start_date')->orderBy('id')
            ->paginate(min((int) $request->query('per_page', 50), 100)));
        $this->attachTeamCounts($page->getCollection()->all());

        return $page;
    }

    /** One event a visitor may open: public or link-only (archived ones stay reachable so history is not lost). */
    public function publicFind(string $id): ?Event
    {
        $event = $this->tenant->withoutTenancy('public event page', fn () => Event::query()->with(['organisation:id,name,slug'])
            ->whereIn('visibility', ['public', 'unlisted'])->whereKey($id)->first());
        if ($event !== null) {
            $this->attachTeamCounts([$event]);
        }

        return $event;
    }

    /** @param array<int, Event> $events */
    private function attachTeamCounts(array $events): void
    {
        $counts = app(PublicTeams::class)->countsByEvent(array_map(fn (Event $e) => $e->id, $events));
        foreach ($events as $e) {
            $e->setAttribute('teams_count', (int) ($counts[$e->id] ?? 0));
        }
    }

    /** Everything, for Super Admin reporting. */
    public function platformList(Request $request): LengthAwarePaginator
    {
        return $this->tenant->withoutTenancy('platform event listing', fn () => Event::query()->with(['organisation:id,name,slug'])
            ->when($request->query('organisation'), fn ($q, $v) => $q->where($q->getModel()->qualifyColumn('organisation_id'), (string) $v))
            ->orderByDesc('start_date')->orderBy('id')
            ->paginate(min((int) $request->query('per_page', 50), 100)));
    }

    /** May this user manage this event? (platform admin, or an active member whose role has events.manage) */
    public function canManage(User $user, Event $event): bool
    {
        if ($user->isPlatformAdmin()) {
            return true;
        }
        $orgId = $event->getAttribute('organisation_id');
        $active = Membership::inOrganisation($orgId)->where('user_id', $user->id)->where('status', 'active')->exists();
        $role = $active ? app(OrganisationRoles::class)->roleOf($user, $orgId) : null;

        return $role !== null && in_array(RoleMatrix::EVENTS_MANAGE, RoleMatrix::matrix()[$role], true);
    }

    /** An event of any organisation by id (for deciding what the caller may do with it). */
    public function locate(string $id): ?Event
    {
        return $this->tenant->withoutTenancy('locate event for ability check', fn () => Event::query()->whereKey($id)->first());
    }

    /** Run a read inside the tenant of an event found through the public directory (so tenant-scoped models work). */
    public function asTenant(Event $event, \Closure $work): mixed
    {
        return $this->tenant->runAs($event->getAttribute('organisation_id'), $work);
    }
}
