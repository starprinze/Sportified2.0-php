<?php

namespace App\Modules\Notifications\Queries;

use App\Core\Tenancy\TenantContext;
use App\Models\User;
use App\Modules\Notifications\Models\Announcement;
use App\Modules\Notifications\Models\AnnouncementRead;
use App\Modules\Notifications\Models\EventFollow;
use App\Modules\Notifications\Models\NotificationPreference;
use App\Modules\Organisations\Models\Membership;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;

/**
 * The ONLY cross-organisation reader of announcements (allow-listed). A user sees an announcement only when:
 *  - they are an ACTIVE member of the publishing organisation, or
 *  - they follow its event and that event is visible to visitors (public or link-only, not archived),
 * and they have not muted its type or switched in-app notifications off.
 */
final class Inbox
{
    public function __construct(private readonly TenantContext $tenant) {}

    private function prefs(User $user): NotificationPreference
    {
        return NotificationPreference::where('user_id', $user->id)->first() ?? tap(new NotificationPreference, fn ($p) => $p->in_app = true);
    }

    /** @return Builder<Announcement> */
    private function visible(User $user): Builder
    {
        $orgIds = Membership::query()->where('user_id', $user->id)->where('status', 'active')->get()->map(fn ($m) => $m->getAttribute('organisation_id'))->all();
        $followed = EventFollow::where('user_id', $user->id)->pluck('event_id')->all();
        $muted = $this->prefs($user)->muted_types ?? [];

        return Announcement::query()
            ->where(function (Builder $q) use ($orgIds, $followed) {
                $q->whereIn($q->getModel()->qualifyColumn('organisation_id'), $orgIds)
                    ->orWhere(fn (Builder $f) => $f->whereIn('event_id', $followed)
                        ->whereHas('event', fn ($e) => $e->whereIn('visibility', ['public', 'unlisted'])->where('status', '!=', 'archived')));
            })
            ->when($muted !== [], fn ($q) => $q->whereNotIn('type', $muted));
    }

    /** @return Collection<int, array<string, mixed>> */
    public function list(User $user, int $limit, bool $unreadOnly): Collection
    {
        if (! $this->prefs($user)->in_app) {
            return collect();
        }

        return $this->tenant->withoutTenancy('user inbox', function () use ($user, $limit, $unreadOnly) {
            $reads = AnnouncementRead::where('user_id', $user->id)->pluck('read_at', 'announcement_id');
            $rows = $this->visible($user)->when($unreadOnly, fn ($q) => $q->whereNotIn('id', $reads->keys()->all()))
                ->orderByDesc('created_at')->orderByDesc('id')->limit(min($limit, 100))->get();

            return $rows->map(fn (Announcement $a) => [
                'id' => $a->id, 'type' => $a->type, 'title' => $a->title, 'body' => $a->body, 'event_id' => $a->event_id,
                'created_at' => $a->created_at?->toIso8601String(), 'read_at' => isset($reads[$a->id]) ? Carbon::parse($reads[$a->id])->toIso8601String() : null,
            ]);
        });
    }

    public function unreadCount(User $user): int
    {
        if (! $this->prefs($user)->in_app) {
            return 0;
        }

        return $this->tenant->withoutTenancy('user inbox count', function () use ($user) {
            $read = AnnouncementRead::where('user_id', $user->id)->pluck('announcement_id')->all();

            return $this->visible($user)->whereNotIn('id', $read)->count();
        });
    }

    /** Mark as read. Ids the user cannot see are silently ignored (never reveal that they exist). @param list<string> $ids */
    public function markRead(User $user, array $ids): int
    {
        return $this->tenant->withoutTenancy('user inbox read', function () use ($user, $ids) {
            $allowed = $this->visible($user)->whereIn('id', $ids)->pluck('id');
            $done = AnnouncementRead::where('user_id', $user->id)->pluck('announcement_id');
            $n = 0;
            foreach ($allowed->diff($done) as $id) {
                $r = new AnnouncementRead;
                $r->user_id = $user->id;
                $r->announcement_id = $id;
                $r->save();
                $n++;
            }

            return $n;
        });
    }

    public function markAllRead(User $user): int
    {
        return $this->tenant->withoutTenancy('user inbox read-all', fn () => $this->markReadIds($user, $this->visible($user)->pluck('id')->all()));
    }

    private function markReadIds(User $user, array $ids): int
    {
        return $this->markRead($user, $ids);
    }

    /** Who should receive the e-mail copy of an announcement. @return Collection<int, User> */
    public function emailAudience(Announcement $a): Collection
    {
        return $this->tenant->withoutTenancy('announcement audience', function () use ($a) {
            $members = Membership::query()->where('status', 'active')->get()->filter(fn ($m) => $m->getAttribute('organisation_id') === $a->getAttribute('organisation_id'))->pluck('user_id');
            $followers = $a->event_id ? EventFollow::where('event_id', $a->event_id)->pluck('user_id') : collect();
            $users = User::whereIn('id', $members->merge($followers)->unique()->all())->whereNull('disabled_at')->get();

            return $users->filter(function (User $u) use ($a) {
                $p = NotificationPreference::where('user_id', $u->id)->first();

                return $p && $p->email && $p->in_app && ! in_array($a->type, $p->muted_types ?? [], true);
            })->values();
        });
    }
}
