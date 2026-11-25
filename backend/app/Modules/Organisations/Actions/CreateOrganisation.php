<?php

namespace App\Modules\Organisations\Actions;

use App\Core\Audit\AuditLogger;
use App\Models\User;
use App\Modules\Organisations\Models\Membership;
use App\Modules\Organisations\Models\Organisation;
use App\Modules\Permissions\OrganisationRoles;
use App\Modules\Permissions\RoleMatrix;
use Illuminate\Support\Facades\DB;

/** The ONE way an organisation comes into existence: tenant row + owner membership + owner role + audit, atomically. */
final class CreateOrganisation
{
    public function __construct(private readonly OrganisationRoles $roles, private readonly AuditLogger $audit) {}

    /** @param array{name: string, type?: ?string, country?: ?string, description?: ?string} $data */
    public function handle(array $data, User $owner, array $audit = []): Organisation
    {
        return DB::transaction(function () use ($data, $owner, $audit) {
            $organisation = Organisation::create([
                'name' => $data['name'],
                'slug' => OrganisationSlug::make($data['name']),
                'type' => $data['type'] ?? 'independent',
                'country' => $data['country'] ?? null,
                'description' => $data['description'] ?? null,
            ]);
            $organisation->status = 'active';
            $organisation->owner_id = $owner->id;
            $organisation->save();

            $membership = new Membership;
            $membership->organisation_id = $organisation->id;
            $membership->user_id = $owner->id;
            $membership->status = 'active';
            $membership->save();

            $this->roles->assign($owner, $organisation->id, RoleMatrix::OWNER);
            $this->audit->record('organisation.created', $organisation, ['owner_id' => $owner->id] + $audit, $organisation->id);

            return $organisation;
        });
    }
}
