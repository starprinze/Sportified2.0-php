<?php

namespace App\Modules\Organisations\Http\Controllers;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiProblem;
use App\Http\Controllers\Controller;
use App\Modules\Organisations\Actions\DecideApplication;
use App\Modules\Organisations\Http\Requests\ApplicationRequest;
use App\Modules\Organisations\Http\Resources\ApplicationResource;
use App\Modules\Organisations\Models\Organisation;
use App\Modules\Organisations\Models\OrganisationApplication;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

/** The applicant's side of onboarding. The application is always the signed-in user's own (looked up by user id). */
final class ApplicationController extends Controller
{
    public function mine(Request $request): JsonResponse
    {
        $apps = OrganisationApplication::where('user_id', $request->user()->id)->latest('created_at')->get();

        return ApplicationResource::collection($apps)->response();
    }

    public function store(ApplicationRequest $request, DecideApplication $decide, AuditLogger $audit): JsonResponse
    {
        $user = $request->user();
        $mode = config('sportified.onboarding_mode');

        if ($mode === 'closed') {
            throw new ApiProblem(403, 'onboarding_closed', 'New organisations are not being accepted right now.');
        }
        if (! $user->hasVerifiedEmail()) {
            throw new ApiProblem(403, 'email_unverified', 'Verify your email address before applying.');
        }
        if (OrganisationApplication::where('user_id', $user->id)->whereIn('status', OrganisationApplication::OPEN)->exists()) {
            throw new ApiProblem(422, 'application_open', 'You already have an application in progress.');
        }
        $this->assertNameFree($request->validated('name'));

        $application = new OrganisationApplication($request->validated());
        $application->user_id = $user->id;
        $application->status = 'submitted';
        $application->submitted_at = now();
        $application->save();
        $audit->record('application.submitted', $application);

        if ($mode === 'auto') {
            $application = $decide->approve($application, null, 'Approved automatically.');
        }

        return (new ApplicationResource($application))->response()->setStatusCode(201);
    }

    /** Answer a request for information: edit the details and send it back for review. */
    public function resubmit(ApplicationRequest $request, string $application, AuditLogger $audit): JsonResponse
    {
        $app = $this->own($request, $application);
        if ($app->status !== 'needs_info') {
            throw new ApiProblem(422, 'not_editable', 'This application can only be edited when more information was requested.');
        }
        $this->assertNameFree($request->validated('name'), $app->id);

        $app->fill($request->validated());
        $app->status = 'submitted';
        $app->submitted_at = now();
        $app->save();
        $audit->record('application.resubmitted', $app);

        return (new ApplicationResource($app))->response()->setStatusCode(200);
    }

    public function withdraw(Request $request, string $application, AuditLogger $audit): JsonResponse
    {
        $app = $this->own($request, $application);
        if (! $app->isOpen()) {
            throw new ApiProblem(422, 'application_closed', 'This application has already been decided or withdrawn.');
        }
        $app->status = 'withdrawn';
        $app->decided_at = now();
        $app->save();
        $audit->record('application.withdrawn', $app);

        return (new ApplicationResource($app))->response()->setStatusCode(200);
    }

    private function own(Request $request, string $id): OrganisationApplication
    {
        return OrganisationApplication::where('user_id', $request->user()->id)->whereKey($id)->firstOrFail();
    }

    private function assertNameFree(string $name, ?string $exceptApplication = null): void
    {
        $taken = Organisation::whereRaw('LOWER(name) = ?', [mb_strtolower($name)])->exists()
            || OrganisationApplication::whereRaw('LOWER(name) = ?', [mb_strtolower($name)])
                ->whereIn('status', OrganisationApplication::OPEN)->when($exceptApplication, fn ($q) => $q->whereKeyNot($exceptApplication))->exists();

        if ($taken) {
            throw ValidationException::withMessages(['name' => ['An organisation with that name already exists or is awaiting review.']]);
        }
    }
}
