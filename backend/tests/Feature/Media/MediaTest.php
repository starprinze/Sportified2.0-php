<?php

use App\Modules\Matches\Models\GameMatch;
use App\Modules\Media\Models\LiveStream;
use App\Modules\Media\Models\MediaItem;
use App\Modules\Media\Services\YouTubeUrl;
use App\Modules\Teams\Models\EventTeam;
use App\Modules\Teams\Models\Team;
use Database\Factories\EventFactory;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;

beforeEach(function () {
    config(['services.cloudinary.cloud_name' => 'demo', 'services.cloudinary.api_key' => 'KEY', 'services.cloudinary.api_secret' => 'SECRET', 'services.cloudinary.folder' => 'sportified']);
    $this->org = $this->makeOrganisation();
    $this->in = fn (Closure $f) => $this->tenant()->runAs($this->org->id, $f);
    $this->base = "/api/v1/organisations/{$this->org->id}";
    $this->event = ($this->in)(fn () => EventFactory::new()->inOrganisation($this->org->id)->create());
    $this->as = fn (string $role = 'media') => Sanctum::actingAs($this->memberOf($this->org, 'active', $role), ['*']);
    $this->folder = "sportified/{$this->org->id}/{$this->event->id}";
    $this->upload = fn (array $o = []) => $o + ['kind' => 'image', 'public_id' => "{$this->folder}/abc", 'url' => "https://res.cloudinary.com/demo/image/upload/v1/{$this->folder}/abc.jpg", 'width' => 800, 'height' => 600];
    $this->mkMatch = fn ($event = null) => ($this->in)(function () use ($event) {
        $event ??= $this->event;
        $ids = collect(['A', 'B'])->map(function ($n) use ($event) {
            $t = new Team(['name' => $n.uniqid()]);
            $t->save();
            $e = new EventTeam(['name' => $t->name]);
            $e->event_id = $event->id;
            $e->team_id = $t->id;
            $e->status = 'active';
            $e->save();

            return $e->id;
        });
        $m = new GameMatch;
        $m->event_id = $event->id;
        $m->match_number = GameMatch::where('event_id', $event->id)->count() + 1;
        $m->entry_a_id = $ids[0];
        $m->entry_b_id = $ids[1];
        $m->save();

        return $m;
    });
});

describe('YouTube URL parsing (server side)', function () {
    it('accepts the supported forms and normalises them', function () {
        foreach (['https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'youtu.be/dQw4w9WgXcQ', 'https://youtube.com/live/dQw4w9WgXcQ?feature=share', 'https://www.youtube.com/embed/dQw4w9WgXcQ', 'https://m.youtube.com/shorts/dQw4w9WgXcQ'] as $u) {
            expect(YouTubeUrl::parse($u))->toBe(['id' => 'dQw4w9WgXcQ', 'url' => 'https://www.youtube.com/watch?v=dQw4w9WgXcQ']);
        }
    });

    it('rejects look-alike hosts, other schemes, markup, short ids and credentials', function () {
        foreach (['https://evil-youtube.com/watch?v=dQw4w9WgXcQ', 'https://youtube.com.evil.io/watch?v=dQw4w9WgXcQ', 'javascript:alert(1)', 'ftp://youtu.be/dQw4w9WgXcQ',
            '<iframe src="https://youtu.be/dQw4w9WgXcQ">', 'https://youtu.be/short', 'https://user:pw@youtu.be/dQw4w9WgXcQ', 'https://youtu.be:8080/dQw4w9WgXcQ', '', 'https://www.youtube.com/watch'] as $u) {
            expect(YouTubeUrl::parse($u))->toBeNull($u);
        }
    });
});

describe('gallery', function () {
    it('signs an upload ticket for this event\'s folder only, and hides the secret', function () {
        ($this->as)();
        $t = $this->postJson("{$this->base}/events/{$this->event->id}/media/ticket", ['kind' => 'video'])->assertOk()->json('data');
        expect($t['folder'])->toBe($this->folder)->and($t['resource_type'])->toBe('video')->and($t['cloud_name'])->toBe('demo')->and($t['api_key'])->toBe('KEY')
            ->and($t['signature'])->toBe(sha1("folder={$this->folder}&timestamp={$t['timestamp']}SECRET"))->and(json_encode($t))->not->toContain('SECRET');
    });

    it('reports a missing Cloudinary configuration instead of failing obscurely', function () {
        config(['services.cloudinary.api_secret' => null]);
        ($this->as)();
        $this->postJson("{$this->base}/events/{$this->event->id}/media/ticket")->assertStatus(503)->assertJsonPath('code', 'media_not_configured');
    });

    it('needs media.manage to sign, register, edit or delete, but any member can list', function () {
        ($this->as)('viewer');
        $this->postJson("{$this->base}/events/{$this->event->id}/media/ticket")->assertForbidden();
        $this->postJson("{$this->base}/events/{$this->event->id}/media", ($this->upload)())->assertForbidden();
        $this->getJson("{$this->base}/events/{$this->event->id}/media")->assertOk();
    });

    it('records a verified upload and refuses foreign folders, foreign hosts, traversal and duplicates', function () {
        ($this->as)();
        $url = "{$this->base}/events/{$this->event->id}/media";
        $this->postJson($url, ($this->upload)())->assertCreated()->assertJsonPath('data.cloudinary_public_id', "{$this->folder}/abc");
        $this->postJson($url, ($this->upload)())->assertStatus(422)->assertJsonPath('code', 'already_registered');
        $this->postJson($url, ($this->upload)(['public_id' => 'sportified/other-org/other-event/x']))->assertStatus(422)->assertJsonPath('code', 'invalid_upload');
        $this->postJson($url, ($this->upload)(['public_id' => "{$this->folder}/../../x", 'url' => "https://res.cloudinary.com/demo/image/upload/{$this->folder}/../../x.jpg"]))->assertStatus(422);
        $this->postJson($url, ($this->upload)(['public_id' => "{$this->folder}/d", 'url' => 'https://evil.example.com/'.$this->folder.'/d.jpg']))->assertStatus(422);
        $this->postJson($url, ($this->upload)(['public_id' => "{$this->folder}/e", 'url' => "https://res.cloudinary.com/someone-else/image/upload/{$this->folder}/e.jpg"]))->assertStatus(422);
        $this->postJson($url, ($this->upload)(['public_id' => "{$this->folder}/f", 'url' => "http://res.cloudinary.com/demo/image/upload/{$this->folder}/f.jpg"]))->assertStatus(422);
        expect(($this->in)(fn () => MediaItem::count()))->toBe(1);
    });

    it('ignores client-supplied event, organisation and creator', function () {
        ($this->as)();
        $this->postJson("{$this->base}/events/{$this->event->id}/media", ($this->upload)(['event_id' => (string) Str::uuid(), 'organisation_id' => (string) Str::uuid(), 'created_by' => (string) Str::uuid()]))->assertCreated();
        $m = ($this->in)(fn () => MediaItem::firstOrFail());
        expect($m->event_id)->toBe($this->event->id)->and($m->organisation_id)->toBe($this->org->id);
    });

    it('edits a caption, and deletes the record even when Cloudinary is unreachable', function () {
        ($this->as)();
        $id = $this->postJson("{$this->base}/events/{$this->event->id}/media", ($this->upload)())->json('data.id');
        $this->patchJson("{$this->base}/media/{$id}", ['caption' => 'Winners'])->assertOk()->assertJsonPath('data.caption', 'Winners');

        Http::fake(['api.cloudinary.com/*' => Http::response('boom', 500)]);
        $this->deleteJson("{$this->base}/media/{$id}")->assertNoContent();
        expect(($this->in)(fn () => MediaItem::count()))->toBe(0);
        Http::assertSent(fn ($r) => str_contains($r->url(), '/image/destroy') && $r['public_id'] === "{$this->folder}/abc" && $r['signature'] === sha1("public_id={$this->folder}/abc&timestamp={$r['timestamp']}SECRET"));
    });

    it('is not touched by another organisation', function () {
        ($this->as)();
        $id = $this->postJson("{$this->base}/events/{$this->event->id}/media", ($this->upload)())->json('data.id');
        $other = $this->makeOrganisation();
        Sanctum::actingAs($this->memberOf($other, 'active', 'owner'), ['*']);
        $this->patchJson("/api/v1/organisations/{$other->id}/media/{$id}", ['caption' => 'x'])->assertNotFound();
        $this->deleteJson("/api/v1/organisations/{$other->id}/media/{$id}")->assertNotFound();
        $this->getJson("/api/v1/organisations/{$this->org->id}/events/{$this->event->id}/media")->assertNotFound();
    });

    it('serves public galleries and counts only for visible events', function () {
        ($this->as)();
        $this->postJson("{$this->base}/events/{$this->event->id}/media", ($this->upload)())->assertCreated();
        $draft = ($this->in)(fn () => EventFactory::new()->inOrganisation($this->org->id)->create(['visibility' => 'draft']));
        $dpid = "sportified/{$this->org->id}/{$draft->id}/z";
        $this->postJson("{$this->base}/events/{$draft->id}/media", ['kind' => 'image', 'public_id' => $dpid, 'url' => "https://res.cloudinary.com/demo/image/upload/{$dpid}.jpg"])->assertCreated();
        app('auth')->forgetGuards();

        $g = $this->getJson("/api/v1/events/{$this->event->id}/media")->assertOk()->json('data');
        expect($g)->toHaveCount(1)->and(array_keys($g[0]))->not->toContain('created_by')->not->toContain('organisation_id');
        $this->getJson("/api/v1/events/{$draft->id}/media")->assertNotFound();
        $this->getJson("/api/v1/media/counts?events={$this->event->id},{$draft->id},nope")->assertOk()->assertJsonPath('data', [$this->event->id => 1]);
    });
});

describe('YouTube stream records', function () {
    beforeEach(function () {
        $this->match = ($this->mkMatch)();
        $this->put = fn (array $b, $m = null) => $this->putJson("{$this->base}/matches/".($m ?? $this->match)->id.'/stream', $b + ['url' => 'https://youtu.be/dQw4w9WgXcQ', 'status' => 'scheduled', 'is_enabled' => false]);
    });

    it('creates a stream with a normalised URL, disabled by default flow, and derives the event from the match', function () {
        ($this->as)();
        $r = ($this->put)(['is_enabled' => true, 'event_id' => (string) Str::uuid()])->assertOk()->json('data');
        expect($r['youtube_url'])->toBe('https://www.youtube.com/watch?v=dQw4w9WgXcQ')->and($r['event_id'])->toBe($this->event->id)->and($r['is_enabled'])->toBeTrue();
    });

    it('validates the link and the status', function () {
        ($this->as)();
        ($this->put)(['url' => 'https://evil.com/watch?v=dQw4w9WgXcQ'])->assertStatus(422);
        ($this->put)(['url' => '<iframe>'])->assertStatus(422);
        ($this->put)(['status' => 'streaming'])->assertStatus(422);
        expect(($this->in)(fn () => LiveStream::count()))->toBe(0);
    });

    it('detects concurrent edits with the version token and never overwrites silently', function () {
        ($this->as)();
        $first = ($this->put)([])->json('data');
        ($this->put)(['status' => 'live'])->assertStatus(409)->assertJsonPath('code', 'conflict');           // no token -> conflict
        $second = ($this->put)(['status' => 'live', 'expected' => $first['updated_at']])->assertOk()->json('data');
        expect($second['status'])->toBe('live')->and($second['updated_at'])->not->toBe($first['updated_at']);
        ($this->put)(['status' => 'ended', 'expected' => $first['updated_at']])->assertStatus(409);           // stale token
        expect(($this->in)(fn () => LiveStream::firstOrFail()->status))->toBe('live');
    });

    it('never changes the match, and the status is only what an organiser set', function () {
        ($this->as)();
        ($this->put)(['status' => 'live', 'is_enabled' => true])->assertOk();
        $m = ($this->in)(fn () => GameMatch::findOrFail($this->match->id));
        expect($m->status)->toBe('upcoming')->and($m->score_a)->toBeNull();
    });

    it('allows one stream per match and removes only the association', function () {
        ($this->as)();
        $id = ($this->put)([])->json('data.id');
        $this->deleteJson("{$this->base}/streams/{$id}")->assertNoContent();
        expect(($this->in)(fn () => LiveStream::count()))->toBe(0)->and(($this->in)(fn () => GameMatch::count()))->toBe(1);
        $this->deleteJson("{$this->base}/streams/{$id}")->assertNotFound();
    });

    it('requires media.manage and keeps tenants apart', function () {
        ($this->as)('viewer');
        ($this->put)([])->assertForbidden();
        $other = $this->makeOrganisation();
        Sanctum::actingAs($this->memberOf($other, 'active', 'owner'), ['*']);
        $this->putJson("/api/v1/organisations/{$other->id}/matches/{$this->match->id}/stream", ['url' => 'https://youtu.be/dQw4w9WgXcQ', 'status' => 'live', 'is_enabled' => true])->assertNotFound();
    });

    it('exposes only ENABLED streams of visible events publicly', function () {
        ($this->as)();
        $m2 = ($this->mkMatch)();
        ($this->put)(['is_enabled' => true])->assertOk();
        ($this->put)(['url' => 'https://youtu.be/AAAAAAAAAAA'], $m2)->assertOk();    // disabled
        $draft = ($this->in)(fn () => EventFactory::new()->inOrganisation($this->org->id)->create(['visibility' => 'draft']));
        $m3 = ($this->mkMatch)($draft);
        ($this->put)(['url' => 'https://youtu.be/BBBBBBBBBBB', 'is_enabled' => true], $m3)->assertOk();
        app('auth')->forgetGuards();

        $pub = $this->getJson("/api/v1/events/{$this->event->id}/streams")->assertOk()->json('data');
        expect($pub)->toHaveCount(1)->and($pub[0]['youtube_video_id'])->toBe('dQw4w9WgXcQ');
        $this->getJson("/api/v1/events/{$draft->id}/streams")->assertNotFound();
        $by = $this->getJson("/api/v1/streams?matches={$this->match->id},{$m2->id},{$m3->id}")->assertOk()->json('data');
        expect(collect($by)->pluck('match_id')->all())->toBe([$this->match->id]);
    });
});
