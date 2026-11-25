<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Pre-tenant: an application exists before its organisation does, so it has no organisation_id of its own.
        Schema::create('organisation_applications', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('name', 150);
            $table->string('type', 32)->default('independent');
            $table->char('country', 2)->nullable();
            $table->string('contact_email', 255);
            $table->string('contact_phone', 40)->nullable();
            $table->text('description')->nullable();
            $table->json('sports')->nullable();
            // submitted | under_review | needs_info | approved | rejected | withdrawn
            $table->string('status', 20)->default('submitted')->index();
            $table->foreignUuid('reviewer_id')->nullable()->constrained('users')->nullOnDelete();
            $table->text('decision_note')->nullable();
            $table->foreignUuid('organisation_id')->nullable()->constrained('organisations')->nullOnDelete();
            $table->timestamp('submitted_at')->nullable();
            $table->timestamp('decided_at')->nullable();
            $table->timestamps();

            $table->index(['user_id', 'status']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('organisation_applications');
    }
};
