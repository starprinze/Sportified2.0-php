<?php

namespace App\Modules\Insights\Http\Controllers;

use App\Core\Tenancy\TenantContext;
use App\Http\Controllers\Controller;
use App\Modules\Insights\Queries\Insights;
use App\Modules\Organisations\Models\Organisation;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class InsightsController extends Controller
{
    public function __construct(private readonly Insights $insights) {}

    public function organisation(TenantContext $tenant): JsonResponse
    {
        return response()->json(['data' => $this->insights->organisation(Organisation::findOrFail($tenant->requireId()))]);
    }

    public function platform(): JsonResponse
    {
        return response()->json(['data' => $this->insights->platform()]);
    }

    public function mine(Request $request): JsonResponse
    {
        return response()->json(['data' => $this->insights->mine($request->user())]);
    }
}
