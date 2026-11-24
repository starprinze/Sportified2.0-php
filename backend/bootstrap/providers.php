<?php

use App\Modules\Auth\AuthServiceProvider;
use App\Modules\Organisations\OrganisationsServiceProvider;
use App\Providers\AppServiceProvider;

return [
    AppServiceProvider::class,
    AuthServiceProvider::class,
    OrganisationsServiceProvider::class,
];
