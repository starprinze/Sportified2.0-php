<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('match_commentary', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('organisation_id')->constrained('organisations')->cascadeOnDelete();
            $table->uuid('match_id');
            $table->string('event_type', 20)->default('note');
            $table->unsignedSmallInteger('minute')->nullable();
            $table->string('body', 500);
            $table->uuid('created_by')->nullable();
            $table->timestamp('created_at')->useCurrent();

            $table->unique(['organisation_id', 'id']);
            $table->index(['match_id', 'created_at']);
            $table->foreign(['organisation_id', 'match_id'])->references(['organisation_id', 'id'])->on('matches')->cascadeOnDelete();
        });

        // Anonymous emoji reactions: one per (match, browser id, emoji). client_id is a random browser token, not an account.
        Schema::create('match_reactions', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('organisation_id')->constrained('organisations')->cascadeOnDelete();
            $table->uuid('match_id');
            $table->string('emoji', 8);
            $table->string('client_id', 64);
            $table->timestamp('created_at')->useCurrent();

            $table->unique(['organisation_id', 'id']);
            $table->unique(['match_id', 'client_id', 'emoji']);
            $table->foreign(['organisation_id', 'match_id'])->references(['organisation_id', 'id'])->on('matches')->cascadeOnDelete();
        });
    }
};
