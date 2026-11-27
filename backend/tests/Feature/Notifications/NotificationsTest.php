<?php

use App\Models\User;
use App\Modules\Matches\Models\GameMatch;
use App\Modules\Notifications\Models\Announcement;
use App\Modules\Notifications\Models\EventFollow;
use App\Modules\Notifications\Notifications\AnnouncementPublished;
use App\Modules\Teams\Models\EventTeam;
use App\Modules\Teams\Models\Team;
use Database\Factories\EventFactory;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;

beforeEach(function () {
    $this->org = $this->makeOrganisation();
    $this->in = fn (Closure $f) => $this->tenant()->runAs($this->org->id, $f);
    $this->base = "/api/v1/organisations/{$this->org->id}";
    $this->event = ($this->in)(fn () => EventFactory::new()->inOrganisation($this->org->id)->create());
    $this->organiser = $this->memberOf($this->org, 'active', 'organiser');
    $this->fan = fn () => User::factory()->create();
    $this->publish = function (array $body = [], ?User $as = null) {
        Sanctum::actingAs($as ?? $this->organiser, ['*']);

        return $this->postJson("{$this->base}/announcements", $body + ['type' => 'announcement', 'title' => 'Hello', 'event_id' => $this->event->id]);
    };
    $this->inbox = function (User $u, string $q = '') {
        Sanctum::actingAs($u, ['*']);

        return collect($this->getJson('/api/v1/me/notifications'.$q)->assertOk()->json('data'));
    };
});

it('requires sign-in for the inbox, preferences and follows', function () {
    foreach (['me/notifications', 'me/notifications/unread-count', 'me/notification-preferences', 'me/follows'] as $p) {
        $this->getJson("/api/v1/{$p}")->assertUnauthorized();
    }
    $this->postJson('/api/v1/me/notifications/read', ['ids' => []])->assertUnauthorized();
});

describe('publishing', function () {
    it('needs notifications.publish and validates the type and the event', function () {
        ($this->publish)([], $this->memberOf($this->org, 'active', 'viewer'))->assertForbidden();
        ($this->publish)(['type' => 'spam'])->assertStatus(422);
        ($this->publish)(['title' => ''])->assertStatus(422);
        ($this->publish)()->assertCreated()->assertJsonPath('data.type', 'announcement');
        $other = $this->makeOrganisation();
        $foreign = $this->tenant()->runAs($other->id, fn () => EventFactory::new()->inOrganisation($other->id)->create());
        ($this->publish)(['event_id' => $foreign->id])->assertStatus(422);
    });

    it('lists, deletes and bulk-clears only with confirmation', function () {
        $id = ($this->publish)()->json('data.id');
        $this->getJson("{$this->base}/announcements")->assertOk()->assertJsonCount(1, 'data');
        $this->deleteJson("{$this->base}/announcements")->assertStatus(422);              // no confirmation: nothing deleted
        expect(($this->in)(fn () => Announcement::count()))->toBe(1);
        $this->deleteJson("{$this->base}/announcements/{$id}")->assertNoContent();
        ($this->publish)();
        $this->deleteJson("{$this->base}/announcements", ['confirm' => true])->assertNoContent();
        expect(($this->in)(fn () => Announcement::count()))->toBe(0);
    });
});

describe('who sees what', function () {
    it('shows an event announcement to followers and to organisation members, not to strangers', function () {
        $follower = ($this->fan)();
        $stranger = ($this->fan)();
        $member = $this->memberOf($this->org, 'active', 'viewer');
        Sanctum::actingAs($follower, ['*']);
        $this->putJson("/api/v1/events/{$this->event->id}/follow")->assertOk();
        ($this->publish)(['title' => 'Semi-finals tomorrow']);

        expect(($this->inbox)($follower)->pluck('title')->all())->toBe(['Semi-finals tomorrow'])
            ->and(($this->inbox)($member))->toHaveCount(1)
            ->and(($this->inbox)($stranger))->toHaveCount(0);
    });

    it('does not show announcements of draft events to followers, nor to suspended members', function () {
        $draft = ($this->in)(fn () => EventFactory::new()->inOrganisation($this->org->id)->create(['visibility' => 'draft']));
        $follower = ($this->fan)();
        $suspended = $this->memberOf($this->org, 'suspended', 'viewer');
        $this->tenant()->withoutTenancy('test', fn () => EventFollow::follow($follower->id, $draft->id));
        ($this->publish)(['event_id' => $draft->id, 'title' => 'Secret']);
        expect(($this->inbox)($follower))->toHaveCount(0)->and(($this->inbox)($suspended))->toHaveCount(0);
    });

    it('cannot follow a draft or unknown event', function () {
        $draft = ($this->in)(fn () => EventFactory::new()->inOrganisation($this->org->id)->create(['visibility' => 'draft']));
        Sanctum::actingAs(($this->fan)(), ['*']);
        $this->putJson("/api/v1/events/{$draft->id}/follow")->assertNotFound();
        $this->putJson('/api/v1/events/'.Str::uuid().'/follow')->assertNotFound();
    });

    it('keeps a user from seeing another organisation\'s announcements', function () {
        $other = $this->makeOrganisation();
        $otherMember = $this->memberOf($other, 'active', 'viewer');
        ($this->publish)(['title' => 'Org A only', 'event_id' => null]);
        expect(($this->inbox)($otherMember))->toHaveCount(0);
    });
});

describe('read state', function () {
    it('tracks unread per user and marks read without touching other users', function () {
        $a = $this->memberOf($this->org, 'active', 'viewer');
        $b = $this->memberOf($this->org, 'active', 'staff');
        ($this->publish)(['title' => 'One']);
        $two = ($this->publish)(['title' => 'Two'])->json('data.id');

        Sanctum::actingAs($a, ['*']);
        $this->getJson('/api/v1/me/notifications/unread-count')->assertJsonPath('data.count', 2);
        $this->postJson('/api/v1/me/notifications/read', ['ids' => [$two]])->assertOk()->assertJsonPath('data.marked', 1);
        $this->postJson('/api/v1/me/notifications/read', ['ids' => [$two]])->assertJsonPath('data.marked', 0); // idempotent
        $this->getJson('/api/v1/me/notifications/unread-count')->assertJsonPath('data.count', 1);
        expect(($this->inbox)($a, '?unread=1')->pluck('title')->all())->toBe(['One']);
        $this->postJson('/api/v1/me/notifications/read-all')->assertOk();
        $this->getJson('/api/v1/me/notifications/unread-count')->assertJsonPath('data.count', 0);

        Sanctum::actingAs($b, ['*']);
        $this->getJson('/api/v1/me/notifications/unread-count')->assertJsonPath('data.count', 2); // b's own state is untouched
    });

    it('ignores ids the user cannot see and rejects malformed ids', function () {
        $id = ($this->publish)()->json('data.id');
        $stranger = ($this->fan)();
        Sanctum::actingAs($stranger, ['*']);
        $this->postJson('/api/v1/me/notifications/read', ['ids' => [$id]])->assertOk()->assertJsonPath('data.marked', 0);
        $this->postJson('/api/v1/me/notifications/read', ['ids' => ['nope']])->assertStatus(422);
    });
});

describe('preferences and e-mail', function () {
    it('defaults to in-app on, e-mail off, and persists changes', function () {
        Sanctum::actingAs(($this->fan)(), ['*']);
        $this->getJson('/api/v1/me/notification-preferences')->assertJsonPath('data', ['in_app' => true, 'email' => false, 'muted_types' => []]);
        $this->putJson('/api/v1/me/notification-preferences', ['email' => true, 'muted_types' => ['reminder', 'reminder']])->assertOk()->assertJsonPath('data.muted_types', ['reminder']);
        $this->putJson('/api/v1/me/notification-preferences', ['muted_types' => ['bogus']])->assertStatus(422);
        $this->getJson('/api/v1/me/notification-preferences')->assertJsonPath('data.email', true);
    });

    it('hides muted types and everything when in-app is off', function () {
        $u = $this->memberOf($this->org, 'active', 'viewer');
        ($this->publish)(['type' => 'reminder', 'title' => 'R']);
        ($this->publish)(['type' => 'announcement', 'title' => 'A']);
        Sanctum::actingAs($u, ['*']);
        $this->putJson('/api/v1/me/notification-preferences', ['muted_types' => ['reminder']]);
        expect(($this->inbox)($u)->pluck('title')->all())->toBe(['A']);
        $this->putJson('/api/v1/me/notification-preferences', ['in_app' => false]);
        expect(($this->inbox)($u))->toHaveCount(0);
        $this->getJson('/api/v1/me/notifications/unread-count')->assertJsonPath('data.count', 0);
    });

    it('queues e-mail only for opted-in users who are not muted, and never for opted-out ones', function () {
        Notification::fake();
        $on = $this->memberOf($this->org, 'active', 'viewer');
        $off = $this->memberOf($this->org, 'active', 'staff');
        $mutedUser = $this->memberOf($this->org, 'active', 'media');
        Sanctum::actingAs($on, ['*']);
        $this->putJson('/api/v1/me/notification-preferences', ['email' => true]);
        Sanctum::actingAs($mutedUser, ['*']);
        $this->putJson('/api/v1/me/notification-preferences', ['email' => true, 'muted_types' => ['announcement']]);

        ($this->publish)();
        Notification::assertSentTo($on, AnnouncementPublished::class);
        Notification::assertNotSentTo($off, AnnouncementPublished::class);
        Notification::assertNotSentTo($mutedUser, AnnouncementPublished::class);
    });

    it('implements ShouldQueue so mail never blocks the request', function () {
        expect(new AnnouncementPublished('t', null, 'announcement'))->toBeInstanceOf(ShouldQueue::class);
    });
});

it('announces a finished match to followers, but not a correction, and following happens when predicting', function () {
    $fan = ($this->fan)();
    $teams = ($this->in)(fn () => collect(['Reds', 'Blues'])->map(function ($n) {
        $t = new Team(['name' => $n]);
        $t->save();
        $e = new EventTeam(['name' => $n]);
        $e->event_id = $this->event->id;
        $e->team_id = $t->id;
        $e->status = 'active';
        $e->save();

        return $e->id;
    }));
    $m = ($this->in)(function () use ($teams) {
        $x = new GameMatch;
        $x->event_id = $this->event->id;
        $x->entry_a_id = $teams[0];
        $x->entry_b_id = $teams[1];
        $x->save();

        return $x;
    });
    Sanctum::actingAs($fan, ['*']);
    $this->putJson("/api/v1/matches/{$m->id}/prediction", ['choice' => 'team_a'])->assertOk();
    expect($this->getJson('/api/v1/me/follows')->json('data'))->toBe([$this->event->id]);

    Sanctum::actingAs($this->organiser, ['*']);
    $this->postJson("{$this->base}/matches/{$m->id}/start");
    $this->putJson("{$this->base}/matches/{$m->id}/score", ['score_a' => 2, 'score_b' => 1]);
    $this->postJson("{$this->base}/matches/{$m->id}/finish")->assertOk();
    $this->postJson("{$this->base}/matches/{$m->id}/correct", ['score_a' => 3, 'score_b' => 1, 'reason' => 'Late goal'])->assertOk();

    expect(($this->inbox)($fan)->pluck('title')->all())->toBe(['Full time: Reds 2–1 Blues']);
});
