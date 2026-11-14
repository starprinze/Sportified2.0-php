<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Canary tenant tables, created ONLY in the testing environment. They model the real shape every tenant-owned
 * parent/child pair will have: organisation_id on both, and a COMPOSITE foreign key so the database itself rejects a
 * child that points at another organisation's parent.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('canary_events', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('organisation_id')->constrained('organisations')->cascadeOnDelete();
            $table->string('name');
            $table->timestamps();

            $table->unique(['organisation_id', 'id']); // target of the composite foreign key below
        });

        Schema::create('canary_matches', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('organisation_id')->constrained('organisations')->cascadeOnDelete();
            $table->uuid('event_id');
            $table->string('label');
            $table->timestamps();

            $table->foreign(['organisation_id', 'event_id'])->references(['organisation_id', 'id'])->on('canary_events')->cascadeOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('canary_matches');
        Schema::dropIfExists('canary_events');
    }
};
