<?php

namespace App\Modules\Organisations\Actions;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiProblem;
use App\Models\User;
use App\Modules\Organisations\Models\OrganisationApplication;
use App\Modules\Organisations\Notifications\ApplicationDecided;
use Illuminate\Support\Facades\DB;

/** Approve / reject / ask for information. Approval creates the organisation, owner membership and role in one transaction. */
final class DecideApplication
{
    public function __construct(private readonly CreateOrganisation $create, private readonly AuditLogger $audit) {}

    public function approve(OrganisationApplication $application, ?User $reviewer, ?string $note = null): OrganisationApplication
    {
        $this->assertOpen($application);

        DB::transaction(function () use ($application, $reviewer, $note) {
            $organisation = $this->create->handle([
                'name' => $application->name, 'type' => $application->type,
                'country' => $application->country, 'description' => $application->description,
            ], $application->applicant, ['application_id' => $application->id]);

            $this->finish($application, 'approved', $reviewer, $note);
            $application->organisation_id = $organisation->id;
            $application->save();
        });

        return $this->notify($application, 'application.approved');
    }

    public function reject(OrganisationApplication $application, User $reviewer, ?string $note): OrganisationApplication
    {
        $this->assertOpen($application);
        $this->finish($application, 'rejected', $reviewer, $note)->save();

        return $this->notify($application, 'application.rejected');
    }

    public function requestInfo(OrganisationApplication $application, User $reviewer, string $note): OrganisationApplication
    {
        $this->assertOpen($application);
        $application->status = 'needs_info';
        $application->reviewer_id = $reviewer->id;
        $application->decision_note = $note;
        $application->save();

        return $this->notify($application, 'application.info_requested');
    }

    private function finish(OrganisationApplication $application, string $status, ?User $reviewer, ?string $note): OrganisationApplication
    {
        $application->status = $status;
        $application->reviewer_id = $reviewer?->id;
        $application->decision_note = $note;
        $application->decided_at = now();

        return $application;
    }

    private function notify(OrganisationApplication $application, string $action): OrganisationApplication
    {
        $this->audit->record($action, $application, ['status' => $application->status], $application->organisation_id);
        $application->applicant->notify(new ApplicationDecided($application));

        return $application;
    }

    private function assertOpen(OrganisationApplication $application): void
    {
        if (! $application->isOpen()) {
            throw new ApiProblem(422, 'application_closed', 'This application has already been decided or withdrawn.');
        }
    }
}
