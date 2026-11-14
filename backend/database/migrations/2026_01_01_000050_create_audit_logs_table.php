<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('audit_logs', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->timestamp('occurred_at', 6);
            $table->uuid('actor_id')->nullable()->index();
            $table->boolean('platform_access')->default(false);
            // Deliberately NOT a foreign key: the trail must outlive the organisation it describes.
            $table->uuid('organisation_id')->nullable();
            $table->string('action', 100);
            $table->string('subject_type')->nullable();
            $table->string('subject_id', 64)->nullable();
            $table->uuid('request_id')->nullable();
            $table->string('ip', 45)->nullable();
            $table->string('user_agent', 255)->nullable();
            $table->json('properties')->nullable();

            $table->index(['organisation_id', 'occurred_at']);
            $table->index('action');
        });

        // Append-only even for raw SQL. (Needs log_bin_trust_function_creators=1 or SUPER where binary logging is on.)
        DB::unprepared("CREATE TRIGGER audit_logs_no_update BEFORE UPDATE ON audit_logs FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'audit_logs is append-only'");
        DB::unprepared("CREATE TRIGGER audit_logs_no_delete BEFORE DELETE ON audit_logs FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'audit_logs is append-only'");
    }

    public function down(): void
    {
        DB::unprepared('DROP TRIGGER IF EXISTS audit_logs_no_update');
        DB::unprepared('DROP TRIGGER IF EXISTS audit_logs_no_delete');
        Schema::dropIfExists('audit_logs');
    }
};
