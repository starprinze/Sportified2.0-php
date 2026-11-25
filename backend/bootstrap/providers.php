<?php

use App\Modules\Admin\AdminServiceProvider;
use App\Modules\Auth\AuthServiceProvider;
use App\Modules\Organisations\OrganisationsServiceProvider;
use App\Modules\Permissions\PermissionsServiceProvider;
use App\Providers\AppServiceProvider;

return [
    AppServiceProvider::class,
    AdminServiceProvider::class,
    AuthServiceProvider::class,
    OrganisationsServiceProvider::class,
    PermissionsServiceProvider::class,
];
