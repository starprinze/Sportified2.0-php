<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('matches', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('organisation_id')->constrained('organisations')->cascadeOnDelete();
            $table->uuid('event_id');
            $table->string('bracket', 20)->default('main');     // main | winners | losers | grand_final | group ...
            $table->unsignedSmallInteger('round')->default(1);
            $table->unsignedSmallInteger('match_number')->default(1);
            $table->uuid('entry_a_id')->nullable();               // event_teams
            $table->uuid('entry_b_id')->nullable();
            $table->unsignedInteger('score_a')->nullable();
            $table->unsignedInteger('score_b')->nullable();
            // upcoming -> live -> finished; cancelled is a separate terminal state.
            $table->string('status', 12)->default('upcoming');
            $table->string('outcome', 10)->nullable();            // team_a | team_b | draw (set only on finish)
            $table->uuid('winner_entry_id')->nullable();
            $table->dateTime('scheduled_at')->nullable();
            $table->string('venue', 120)->nullable();
            $table->string('phase', 12)->nullable();               // in-play phase while live: halftime, break, extra_time, penalties
            $table->text('summary')->nullable();                  // written recap
            $table->dateTime('prediction_deadline')->nullable();   // earlier cut-off for predictions (never later than kick-off)
            $table->boolean('locked')->default(false);            // protects a hand-arranged fixture from regeneration
            $table->uuid('next_match_id')->nullable();            // knockout advancement target
            $table->string('next_slot', 1)->nullable();           // a | b
            $table->unsignedInteger('result_version')->default(0); // bumps on finish and on every correction
            $table->dateTime('started_at')->nullable();
            $table->dateTime('finished_at')->nullable();
            $table->string('cancel_reason', 255)->nullable();
            $table->timestamps();

            $table->unique(['organisation_id', 'id']);
            $table->unique(['event_id', 'bracket', 'round', 'match_number']);
            $table->index(['event_id', 'status']);
            $table->foreign(['organisation_id', 'event_id'])->references(['organisation_id', 'id'])->on('events')->restrictOnDelete();
            $table->foreign(['organisation_id', 'entry_a_id'])->references(['organisation_id', 'id'])->on('event_teams')->restrictOnDelete();
            $table->foreign(['organisation_id', 'entry_b_id'])->references(['organisation_id', 'id'])->on('event_teams')->restrictOnDelete();
            $table->foreign(['organisation_id', 'winner_entry_id'])->references(['organisation_id', 'id'])->on('event_teams')->restrictOnDelete();
        });

        // Append-only history of every result (first finish and each correction): tournament history is never overwritten.
        Schema::create('match_result_revisions', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('organisation_id')->constrained('organisations')->cascadeOnDelete();
            $table->uuid('match_id');
            $table->unsignedInteger('version');
            $table->unsignedInteger('score_a');
            $table->unsignedInteger('score_b');
            $table->string('outcome', 10);
            $table->uuid('winner_entry_id')->nullable();
            $table->string('reason', 255)->nullable();
            $table->uuid('actor_id')->nullable();
            $table->timestamp('created_at')->useCurrent();

            $table->unique(['match_id', 'version']);
            $table->foreign(['organisation_id', 'match_id'])->references(['organisation_id', 'id'])->on('matches')->restrictOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('match_result_revisions');
        Schema::dropIfExists('matches');
    }
};
