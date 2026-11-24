<?php

namespace App\Modules\Auth\Console;

use App\Core\Audit\AuditLogger;
use App\Models\User;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rules\Password;

/**
 * The only way to create the first Super Admin: an operator with server access runs this. There is no public
 * "claim the first admin" endpoint and no hardcoded email address.
 */
final class MakeSuperAdminCommand extends Command
{
    protected $signature = 'sportified:make-super-admin {email : Email address of the account} {--name= : Name, when creating a new account}';

    protected $description = 'Create a Super Admin account, or promote an existing account to Super Admin';

    public function handle(AuditLogger $audit): int
    {
        $email = mb_strtolower(trim((string) $this->argument('email')));

        if (Validator::make(['email' => $email], ['email' => ['required', 'email:rfc', 'max:255']])->fails()) {
            $this->error('That is not a valid email address.');

            return self::INVALID;
        }

        $user = User::where('email', $email)->first();
        $created = false;

        if ($user === null) {
            $password = (string) $this->secret('Password for the new account (input hidden)');
            $validator = Validator::make(['password' => $password], ['password' => ['required', 'max:128', Password::defaults()]]);
            if ($validator->fails()) {
                $this->error($validator->errors()->first('password'));

                return self::INVALID;
            }

            $user = User::create([
                'name' => (string) ($this->option('name') ?: strstr($email, '@', true)),
                'email' => $email,
                'password' => $password,
            ]);
            $created = true;
        } elseif ($user->isPlatformAdmin()) {
            $this->info("{$email} is already a Super Admin.");

            return self::SUCCESS;
        }

        // Direct assignment on purpose: these columns are not mass-assignable.
        $user->platform_role = User::ROLE_SUPER_ADMIN;
        $user->disabled_at = null;
        if ($user->email_verified_at === null) {
            $user->email_verified_at = now(); // the operator vouches for the address
        }
        $user->save();

        $audit->record('platform.super_admin_granted', $user, ['created' => $created, 'via' => 'artisan']);

        $this->info(($created ? 'Created' : 'Promoted')." Super Admin {$email}.");

        return self::SUCCESS;
    }
}
