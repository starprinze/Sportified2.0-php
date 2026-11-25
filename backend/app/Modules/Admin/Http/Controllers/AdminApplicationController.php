<?php

namespace App\Modules\Admin\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Organisations\Actions\DecideApplication;
use App\Modules\Organisations\Http\Requests\DecisionRequest;
use App\Modules\Organisations\Http\Resources\ApplicationResource;
use App\Modules\Organisations\Models\OrganisationApplication;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** The review queue. */
final class AdminApplicationController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $status = $request->query('status');
        $apps = OrganisationApplication::with('applicant')
            ->when(is_string($status) && $status !== 'all', fn ($q) => $q->where('status', $status))
            ->when($status === null, fn ($q) => $q->whereIn('status', OrganisationApplication::OPEN))
            ->orderBy('submitted_at')->paginate(min((int) $request->query('per_page', 25), 100));

        return ApplicationResource::collection($apps)->response();
    }

    public function approve(DecisionRequest $request, string $application, DecideApplication $decide): JsonResponse
    {
        $app = $decide->approve($this->find($application), $request->user(), $request->validated('note'));

        return (new ApplicationResource($app->load('applicant')))->response()->setStatusCode(200);
    }

    public function reject(DecisionRequest $request, string $application, DecideApplication $decide): JsonResponse
    {
        $app = $decide->reject($this->find($application), $request->user(), $request->validated('note'));

        return (new ApplicationResource($app->load('applicant')))->response()->setStatusCode(200);
    }

    public function requestInfo(DecisionRequest $request, string $application, DecideApplication $decide): JsonResponse
    {
        $app = $decide->requestInfo($this->find($application), $request->user(), $request->validated('note'));

        return (new ApplicationResource($app->load('applicant')))->response()->setStatusCode(200);
    }

    private function find(string $id): OrganisationApplication
    {
        return OrganisationApplication::with('applicant')->findOrFail($id);
    }
}
