<?php

namespace App\Modules\Notifications;

use App\Modules\Matches\Events\ResultRecorded;
use App\Modules\Notifications\Listeners\AnnounceResult;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\ServiceProvider;

/** Stage 9: announcements, in-app inbox with read state, preferences, follows, queued e-mail. */
final class NotificationsServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        $this->loadMigrationsFrom(__DIR__.'/Database/Migrations');
        Event::listen(ResultRecorded::class, AnnounceResult::class);
        Route::middleware('api')->prefix('api/v1')->group(__DIR__.'/routes.php');
    }
}
