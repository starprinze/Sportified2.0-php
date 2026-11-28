<?php

use App\Modules\Admin\AdminServiceProvider;
use App\Modules\Auth\AuthServiceProvider;
use App\Modules\Engagement\EngagementServiceProvider;
use App\Modules\Events\EventsServiceProvider;
use App\Modules\Exports\ExportServiceProvider;
use App\Modules\Insights\InsightsServiceProvider;
use App\Modules\Matches\MatchesServiceProvider;
use App\Modules\Media\MediaServiceProvider;
use App\Modules\Notifications\NotificationsServiceProvider;
use App\Modules\Organisations\OrganisationsServiceProvider;
use App\Modules\Permissions\PermissionsServiceProvider;
use App\Modules\Predictions\PredictionsServiceProvider;
use App\Modules\Settings\SettingsServiceProvider;
use App\Modules\Standings\StandingsServiceProvider;
use App\Modules\Teams\TeamsServiceProvider;
use App\Providers\AppServiceProvider;

return [
    AppServiceProvider::class,
    AdminServiceProvider::class,
    AuthServiceProvider::class,
    // Teams routes register before Events so the route-matrix positive control reaches event children before the event's DELETE runs.
    EngagementServiceProvider::class, // before Matches: its DELETE must run before the match it hangs off is deleted
    MatchesServiceProvider::class,
    MediaServiceProvider::class,
    ExportServiceProvider::class,
    InsightsServiceProvider::class,
    NotificationsServiceProvider::class,
    PredictionsServiceProvider::class,
    StandingsServiceProvider::class,
    TeamsServiceProvider::class,
    EventsServiceProvider::class,
    OrganisationsServiceProvider::class,
    PermissionsServiceProvider::class,
    SettingsServiceProvider::class,
];
