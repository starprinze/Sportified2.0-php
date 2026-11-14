<?php

use App\Core\Audit\AuditLog;
use App\Core\Audit\AuditLogger;
use Illuminate\Database\Eloquent\MassAssignmentException;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;

it('records who did what, where, with request context', function () {
    $user = $this->platformAdmin();
    $org = $this->makeOrganisation();
    $this->actingAs($user);
    request()->attributes->set('request_id', $id = (string) Str::uuid());

    $log = app(AuditLogger::class)->record('organisation.updated', $org, ['field' => 'name'], $org->id);

    expect($log->fresh())
        ->actor_id->toBe($user->id)
        ->organisation_id->toBe($org->id)
        ->action->toBe('organisation.updated')
        ->subject_type->toBe($org::class)
        ->subject_id->toBe($org->id)
        ->request_id->toBe($id)
        ->properties->toBe(['field' => 'name'])
        ->occurred_at->not->toBeNull();
});

describe('is append-only', function () {
    beforeEach(function () {
        $this->log = app(AuditLogger::class)->record('thing.happened');
    });

    it('refuses model updates', fn () => expect(function () {
        $this->log->action = 'tampered';
        $this->log->save();
    })->toThrow(LogicException::class));

    it('refuses model deletes', fn () => expect(fn () => $this->log->delete())->toThrow(LogicException::class));

    it('refuses mass assignment', fn () => expect(fn () => AuditLog::create(['action' => 'x', 'occurred_at' => now()]))->toThrow(MassAssignmentException::class));

    it('refuses raw SQL updates and deletes (database triggers)', function () {
        expect(fn () => DB::table('audit_logs')->where('id', $this->log->id)->update(['action' => 'tampered']))
            ->toThrow(QueryException::class, 'append-only');
        expect(fn () => DB::table('audit_logs')->where('id', $this->log->id)->delete())
            ->toThrow(QueryException::class, 'append-only');
        expect(AuditLog::find($this->log->id)->action)->toBe('thing.happened');
    });
});

it('survives deletion of the organisation it describes', function () {
    $org = $this->makeOrganisation();
    $log = app(AuditLogger::class)->record('x', null, [], $org->id);
    $org->forceDelete();

    expect(AuditLog::find($log->id))->not->toBeNull();
});

describe('request ids', function () {
    it('are assigned to every API response', function () {
        $res = $this->getJson('/api/v1/health');
        expect(Str::isUuid($res->headers->get('X-Request-Id')))->toBeTrue();
    });

    it('echo a well-formed caller-supplied id', function () {
        $id = (string) Str::uuid();
        expect($this->getJson('/api/v1/health', ['X-Request-Id' => $id])->headers->get('X-Request-Id'))->toBe($id);
    });

    it('replace a malformed caller-supplied id (no log injection)', function () {
        $res = $this->getJson('/api/v1/health', ['X-Request-Id' => 'abc def; DROP TABLE']);
        $given = $res->headers->get('X-Request-Id');
        expect(Str::isUuid($given))->toBeTrue()->and($given)->not->toContain('DROP');
    });
});
