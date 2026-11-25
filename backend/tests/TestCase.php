<?php

namespace Tests;

use App\Core\Tenancy\TenantContext;
use App\Models\User;
use App\Modules\Organisations\Models\Membership;
use App\Modules\Organisations\Models\Organisation;
use App\Modules\Permissions\OrganisationRoles;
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

    /** A user who is a member of the organisation (default: active, with the owner role, so they may do everything). */
    protected function memberOf(Organisation $organisation, string $status = 'active', string $role = 'owner'): User
    {
        $user = User::factory()->create();
        $membership = new Membership;
        $membership->forceFill(['organisation_id' => $organisation->id, 'user_id' => $user->id, 'status' => $status])->save();
        app(OrganisationRoles::class)->assign($user, $organisation->id, $role);

        return $user;
    }

    protected function platformAdmin(): User
    {
        return User::factory()->platformAdmin()->create();
    }

    private bool $spaMode = false;

    private ?string $spaSessionCookie = null;

    /**
     * Behave like the React app talking to Sanctum: the right Origin/Referer (Sanctum only starts a cookie session for
     * those), and a real cookie round trip. Each request is treated as a fresh process (cached guards and the session
     * store are dropped) and the session lives in files, so a test only sees what a browser would see.
     */
    protected function spa(): static
    {
        $this->spaMode = true;
        config(['session.driver' => 'file']);

        return $this->withHeaders(['Origin' => 'http://localhost:8080', 'Referer' => 'http://localhost:8080/']);
    }

    public function call($method, $uri, $parameters = [], $cookies = [], $files = [], $server = [], $content = null)
    {
        $name = config('session.cookie');

        if ($this->spaMode) {
            $this->app['auth']->forgetGuards();
            $this->app['session']->forgetDrivers();
            $this->app->forgetInstance('session.store');
            if ($this->spaSessionCookie !== null) {
                $cookies[$name] = $this->spaSessionCookie;
            }
        }

        $response = parent::call($method, $uri, $parameters, $cookies, $files, $server, $content);

        if ($this->spaMode && ($cookie = collect($response->headers->getCookies())->first(fn ($c) => $c->getName() === $name))) {
            $this->spaSessionCookie = $cookie->getValue();
        }

        return $response;
    }

    protected function tenant(): TenantContext
    {
        return app(TenantContext::class);
    }
}
