<?php

use App\Modules\Permissions\RoleMatrix;
use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    public function up(): void
    {
        RoleMatrix::sync();
    }

    public function down(): void {}
};
