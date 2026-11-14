<?php

namespace Tests\Support;

use App\Core\Tenancy\Jobs\RunsForOrganisation;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

/** A queued job that reads tenant data. `$seen` collects what it could see, for assertions. */
class CanaryJob implements ShouldQueue
{
    use Queueable;

    /** @var list<string> */
    public static array $seen = [];

    public function __construct(public string $organisationId, public bool $withTenantMiddleware = true) {}

    /** @return list<object> */
    public function middleware(): array
    {
        return $this->withTenantMiddleware ? [new RunsForOrganisation($this->organisationId)] : [];
    }

    public function handle(): void
    {
        self::$seen = CanaryEvent::query()->orderBy('name')->pluck('name')->all();
    }
}
