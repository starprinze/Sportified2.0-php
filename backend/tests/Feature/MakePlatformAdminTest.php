<?php

use App\Models\User;

it('promotes an existing user and refuses unknown e-mails', function () {
    $u = User::factory()->create(['email' => 'boss@example.test']);
    $this->artisan('sportified:make-admin', ['email' => 'nobody@example.test'])->assertFailed();
    $this->artisan('sportified:make-admin', ['email' => ' BOSS@example.test '])->assertSuccessful();
    expect($u->refresh()->platform_role)->toBe(User::ROLE_SUPER_ADMIN);
});
