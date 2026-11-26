<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('predictions', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('organisation_id')->constrained('organisations')->cascadeOnDelete();
            $table->uuid('event_id');
            $table->uuid('match_id');
            $table->foreignUuid('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('choice', 10);                          // team_a | team_b | draw
            $table->string('result', 10)->nullable();              // correct | incorrect, set at settlement
            $table->integer('points_awarded')->default(0);         // net points currently held (sum of this prediction's ledger rows)
            $table->dateTime('settled_at')->nullable();
            $table->timestamps();

            $table->unique(['organisation_id', 'id']);
            $table->unique(['match_id', 'user_id']);               // ONE prediction per user per match, enforced by the database
            $table->index(['event_id', 'user_id']);
            $table->foreign(['organisation_id', 'event_id'])->references(['organisation_id', 'id'])->on('events')->restrictOnDelete();
            $table->foreign(['organisation_id', 'match_id'])->references(['organisation_id', 'id'])->on('matches')->restrictOnDelete();
        });

        // Append-only ledger. Points are never edited: a correction adds a reversal row and a new award row.
        Schema::create('points_ledger', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('organisation_id')->constrained('organisations')->cascadeOnDelete();
            $table->uuid('event_id');
            $table->uuid('match_id');
            $table->uuid('prediction_id');
            $table->foreignUuid('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('kind', 10);                            // award | reversal
            $table->integer('points');                             // award: +10 ; reversal: the negative of what it undoes
            $table->unsignedInteger('result_version');             // the match result this row belongs to
            $table->string('reason', 120)->nullable();
            $table->timestamp('created_at')->useCurrent();

            $table->unique(['organisation_id', 'id']);
            // The double-award guard: a given prediction can receive at most one award and one reversal per result version.
            $table->unique(['prediction_id', 'result_version', 'kind']);
            $table->index(['event_id', 'user_id']);
            $table->foreign(['organisation_id', 'event_id'])->references(['organisation_id', 'id'])->on('events')->restrictOnDelete();
            $table->foreign(['organisation_id', 'match_id'])->references(['organisation_id', 'id'])->on('matches')->restrictOnDelete();
            $table->foreign(['organisation_id', 'prediction_id'])->references(['organisation_id', 'id'])->on('predictions')->restrictOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('points_ledger');
        Schema::dropIfExists('predictions');
    }
};
