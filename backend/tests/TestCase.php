<?php

namespace Tests;

use App\Core\Tenancy\TenantContext;
use App\Models\User;
use App\Modules\Organisations\Models\Membership;
use App\Modules\Organisations\Models\Organisation;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Tests\Support\CanaryRoutes;

abstract class TestCase extends BaseTestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        CanaryRoutes::register();
        // Every test starts with no tenant established, exactly like a fresh request.
        app(TenantContext::class)->clear();
    }

    protected function makeOrganisation(array $attributes = []): Organisation
    {
        return Organisation::factory()->create($attributes);
    }

    /** A user who is an active member of the organisation. */
    protected function memberOf(Organisation $organisation, string $status = 'active'): User
    {
        $user = User::factory()->create();
        $membership = new Membership;
        $membership->forceFill(['organisation_id' => $organisation->id, 'user_id' => $user->id, 'status' => $status])->save();

        return $user;
    }

    protected function platformAdmin(): User
    {
        return User::factory()->platformAdmin()->create();
    }

    protected function tenant(): TenantContext
    {
        return app(TenantContext::class);
    }
}
