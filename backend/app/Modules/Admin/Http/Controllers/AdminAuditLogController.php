<?php

namespace App\Modules\Admin\Http\Controllers;

use App\Core\Audit\AuditLog;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class AdminAuditLogController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $request->validate(['action' => ['nullable', 'string', 'max:80'], 'organisation' => ['nullable', 'uuid'], 'actor' => ['nullable', 'uuid']]);

        $page = AuditLog::query()->with('actor')
            ->when($request->query('action'), fn ($q, $v) => $q->where('action', $v))
            ->when($request->query('organisation'), fn ($q, $v) => $q->forOrganisation($v))
            ->when($request->query('actor'), fn ($q, $v) => $q->where('actor_id', $v))
            ->orderByDesc('occurred_at')->paginate(min((int) $request->query('per_page', 50), 100));

        return response()->json([
            'data' => $page->map(fn (AuditLog $l) => $l->toSummary())->values(),
            'meta' => ['current_page' => $page->currentPage(), 'last_page' => $page->lastPage(), 'total' => $page->total()],
        ]);
    }
}
