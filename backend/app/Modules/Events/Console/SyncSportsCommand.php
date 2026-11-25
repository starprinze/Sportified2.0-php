<?php

namespace App\Modules\Events\Console;

use App\Modules\Events\SportsRegistry;
use Illuminate\Console\Command;

final class SyncSportsCommand extends Command
{
    protected $signature = 'sportified:sync-sports';

    protected $description = 'Create or restore the built-in sports (safe to re-run; sports added by admins are untouched)';

    public function handle(): int
    {
        SportsRegistry::sync();
        $this->info('Built-in sports synced.');

        return self::SUCCESS;
    }
}
