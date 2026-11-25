<?php

namespace App\Modules\Permissions\Console;

use App\Modules\Permissions\RoleMatrix;
use Illuminate\Console\Command;

final class SyncRolesCommand extends Command
{
    protected $signature = 'sportified:sync-roles';

    protected $description = 'Create or update the global role and permission definitions from the role matrix (safe to re-run; run on every deploy)';

    public function handle(): int
    {
        RoleMatrix::sync();
        $this->info('Roles synced: '.implode(', ', RoleMatrix::ROLES));

        return self::SUCCESS;
    }
}
