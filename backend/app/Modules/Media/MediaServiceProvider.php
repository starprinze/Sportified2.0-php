<?php

namespace App\Modules\Media;

use Illuminate\Support\Facades\Route;
use Illuminate\Support\ServiceProvider;

/** Stage 10: Cloudinary galleries and YouTube stream records. */
final class MediaServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        $this->loadMigrationsFrom(__DIR__.'/Database/Migrations');
        Route::middleware('api')->prefix('api/v1')->group(__DIR__.'/routes.php');
    }
}
