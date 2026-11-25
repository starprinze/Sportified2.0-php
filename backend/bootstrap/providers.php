<?php

use App\Modules\Admin\AdminServiceProvider;
use App\Modules\Auth\AuthServiceProvider;
use App\Modules\Events\EventsServiceProvider;
use App\Modules\Organisations\OrganisationsServiceProvider;
use App\Modules\Permissions\PermissionsServiceProvider;
use App\Modules\Settings\SettingsServiceProvider;
use App\Providers\AppServiceProvider;

return [
    AppServiceProvider::class,
    AdminServiceProvider::class,
    AuthServiceProvider::class,
    EventsServiceProvider::class,
    OrganisationsServiceProvider::class,
    PermissionsServiceProvider::class,
    SettingsServiceProvider::class,
];
