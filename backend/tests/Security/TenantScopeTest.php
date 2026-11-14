<?php

use App\Core\Tenancy\Exceptions\CrossTenantWrite;
use App\Core\Tenancy\Exceptions\MissingTenantContext;
use Illuminate\Database\Eloquent\MassAssignmentException;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Tests\Support\CanaryEvent;
use Tests\Support\CanaryJob;
use Tests\Support\CanaryMatch;

beforeEach(function () {
    $this->orgA = $this->makeOrganisation();
    $this->orgB = $this->makeOrganisation();
    $this->eventA = $this->tenant()->runAs($this->orgA->id, fn () => CanaryEvent::create(['name' => 'A1']));
    $this->eventB = $this->tenant()->runAs($this->orgB->id, fn () => CanaryEvent::create(['name' => 'B1']));
});

describe('fails closed', function () {
    it('refuses every kind of query when no organisation is established', function (string $kind) {
        $query = match ($kind) {
            'get' => fn () => CanaryEvent::query()->get(),
            'count' => fn () => CanaryEvent::query()->count(),
            'find' => fn () => CanaryEvent::query()->find($this->eventA->id),
            'create' => fn () => CanaryEvent::create(['name' => 'orphan']),
            'update' => fn () => CanaryEvent::query()->update(['name' => 'x']),
            'delete' => fn () => CanaryEvent::query()->delete(),
        };

        expect($query)->toThrow(MissingTenantContext::class);
    })->with(['get', 'count', 'find', 'create', 'update', 'delete']);
});

describe('scoping', function () {
    it('only ever sees the current organisation\'s rows', function () {
        $this->tenant()->runAs($this->orgA->id, function () {
            expect(CanaryEvent::pluck('name')->all())->toBe(['A1'])
                ->and(CanaryEvent::find($this->eventB->id))->toBeNull()
                ->and(CanaryEvent::count())->toBe(1);
        });
    });

    it('cannot bulk update or delete another organisation\'s rows', function () {
        $this->tenant()->runAs($this->orgB->id, function () {
            expect(CanaryEvent::query()->whereKey($this->eventA->id)->update(['name' => 'hijacked']))->toBe(0)
                ->and(CanaryEvent::query()->whereKey($this->eventA->id)->delete())->toBe(0);
        });

        $this->tenant()->runAs($this->orgA->id, fn () => expect(CanaryEvent::find($this->eventA->id)?->name)->toBe('A1'));
    });

    it('stamps organisation_id from the tenant context on create', function () {
        $created = $this->tenant()->runAs($this->orgA->id, fn () => CanaryEvent::create(['name' => 'A2']));

        expect($created->organisation_id)->toBe($this->orgA->id);
    });
});

describe('forged organisation ids', function () {
    it('rejects mass assignment of organisation_id', function () {
        $this->tenant()->runAs($this->orgA->id, fn () => CanaryEvent::create(['name' => 'x', 'organisation_id' => $this->orgB->id]));
    })->throws(MassAssignmentException::class);

    it('rejects creating a row in another organisation even when forced', function () {
        $this->tenant()->runAs($this->orgA->id, function () {
            (new CanaryEvent)->forceFill(['name' => 'x', 'organisation_id' => $this->orgB->id])->save();
        });
    })->throws(CrossTenantWrite::class);

    it('rejects moving a row to another organisation', function () {
        $this->tenant()->runAs($this->orgA->id, function () {
            $event = CanaryEvent::first();
            $event->organisation_id = $this->orgB->id;
            $event->save();
        });
    })->throws(CrossTenantWrite::class);
});

describe('deliberate bypass', function () {
    it('sees every organisation only inside withoutTenancy, and still needs an explicit organisation to write', function () {
        expect($this->tenant()->withoutTenancy('test', fn () => CanaryEvent::count()))->toBe(2);

        expect(fn () => $this->tenant()->withoutTenancy('test', fn () => CanaryEvent::create(['name' => 'no org'])))
            ->toThrow(MissingTenantContext::class);

        $row = $this->tenant()->withoutTenancy('test', function () {
            $model = (new CanaryEvent)->forceFill(['name' => 'explicit', 'organisation_id' => $this->orgA->id]);
            $model->save();

            return $model;
        });
        expect($row->organisation_id)->toBe($this->orgA->id);
    });

    it('restores the previous context after runAs, even when the callback throws', function () {
        $this->tenant()->set($this->orgA->id);

        try {
            $this->tenant()->runAs($this->orgB->id, fn () => throw new RuntimeException('boom'));
        } catch (RuntimeException) {
        }

        expect($this->tenant()->id())->toBe($this->orgA->id);

        $this->tenant()->withoutTenancy('x', function () {
            try {
                $this->tenant()->withoutTenancy('y', fn () => throw new RuntimeException('boom'));
            } catch (RuntimeException) {
            }
            expect($this->tenant()->isBypassed())->toBeTrue(); // outer bypass still active
        });
        expect($this->tenant()->isBypassed())->toBeFalse();
    });
});

describe('database-level defence (composite foreign key)', function () {
    it('rejects a child row that points at another organisation\'s parent, even through raw SQL', function () {
        expect(fn () => DB::table('canary_matches')->insert([
            'id' => (string) Str::uuid7(),
            'organisation_id' => $this->orgB->id,
            'event_id' => $this->eventA->id, // parent belongs to organisation A
            'label' => 'smuggled',
        ]))->toThrow(QueryException::class);
    });

    it('accepts a child in the same organisation as its parent', function () {
        $match = $this->tenant()->runAs($this->orgA->id, fn () => CanaryMatch::create(['label' => 'ok', 'event_id' => $this->eventA->id]));

        expect($match->organisation_id)->toBe($this->orgA->id);
    });
});

describe('queue jobs', function () {
    it('re-establish the tenant context from the organisation id they carry', function () {
        dispatch_sync(new CanaryJob($this->orgA->id));
        expect(CanaryJob::$seen)->toBe(['A1']);

        dispatch_sync(new CanaryJob($this->orgB->id));
        expect(CanaryJob::$seen)->toBe(['B1'])
            ->and($this->tenant()->id())->toBeNull(); // nothing leaks back out of the job
    });

    it('fail closed when a job forgets the tenant middleware', function () {
        dispatch_sync(new CanaryJob($this->orgA->id, withTenantMiddleware: false));
    })->throws(MissingTenantContext::class);
});
