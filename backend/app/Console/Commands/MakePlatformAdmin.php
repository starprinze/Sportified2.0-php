<?php

namespace App\Console\Commands;

use App\Models\User;
use Illuminate\Console\Command;

/** Server-side only way to create the first (or another) platform administrator. There is no public bootstrap. */
class MakePlatformAdmin extends Command
{
    protected $signature = 'sportified:make-admin {email : E-mail of an existing, registered user}';

    protected $description = 'Promote an existing user to platform administrator (Super Admin)';

    public function handle(): int
    {
        $user = User::where('email', mb_strtolower(trim((string) $this->argument('email'))))->first();
        if ($user === null) {
            $this->error('No user with that e-mail. Register the account first.');

            return self::FAILURE;
        }
        $user->forceFill(['platform_role' => User::ROLE_SUPER_ADMIN])->save();
        $this->info("{$user->email} is now a platform administrator.");

        return self::SUCCESS;
    }
}
