<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Organisation-level identity of a team (reused across events by an explicit choice, never by name matching).
        Schema::create('teams', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('organisation_id')->constrained('organisations')->cascadeOnDelete();
            $table->string('name', 120);
            $table->string('short_name', 12)->nullable();
            $table->string('department', 120)->nullable(); // affiliation: school department, club, company unit...
            $table->string('logo_url', 500)->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->unique(['organisation_id', 'id']);
            $table->index(['organisation_id', 'name']);
        });

        // A team's participation in one event (seed, captain, status are properties of this edition).
        Schema::create('event_teams', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('organisation_id')->constrained('organisations')->cascadeOnDelete();
            $table->uuid('event_id');
            $table->uuid('team_id');
            $table->string('name', 120); // display name for this edition (snapshot of the team's name at entry)
            $table->string('captain', 120)->nullable();
            $table->text('roster_notes')->nullable();
            $table->unsignedSmallInteger('seed')->nullable();
            $table->string('status', 12)->default('active'); // active | withdrawn
            $table->timestamps();

            $table->unique(['organisation_id', 'id']);
            $table->unique(['event_id', 'team_id']); // a team enters an event once
            $table->foreign(['organisation_id', 'event_id'])->references(['organisation_id', 'id'])->on('events')->restrictOnDelete();
            $table->foreign(['organisation_id', 'team_id'])->references(['organisation_id', 'id'])->on('teams')->restrictOnDelete();
            $table->index(['event_id', 'status']);
        });

        // A person within an organisation (identity), so the same player can appear in several events.
        Schema::create('players', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('organisation_id')->constrained('organisations')->cascadeOnDelete();
            $table->string('name', 120);
            $table->string('photo_url', 500)->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->unique(['organisation_id', 'id']);
            $table->index(['organisation_id', 'name']);
        });

        Schema::create('roster_entries', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('organisation_id')->constrained('organisations')->cascadeOnDelete();
            $table->uuid('event_id');
            $table->uuid('event_team_id');
            $table->uuid('player_id');
            $table->unsignedSmallInteger('jersey_number')->nullable();
            $table->string('position', 40)->nullable();
            $table->boolean('is_captain')->default(false);
            $table->timestamps();

            $table->unique(['organisation_id', 'id']);
            $table->unique(['event_id', 'player_id']);          // one team per player per event
            $table->unique(['event_team_id', 'jersey_number']); // jersey numbers are unique within a roster (NULLs allowed)
            $table->foreign(['organisation_id', 'event_id'])->references(['organisation_id', 'id'])->on('events')->restrictOnDelete();
            $table->foreign(['organisation_id', 'event_team_id'])->references(['organisation_id', 'id'])->on('event_teams')->cascadeOnDelete();
            $table->foreign(['organisation_id', 'player_id'])->references(['organisation_id', 'id'])->on('players')->restrictOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('roster_entries');
        Schema::dropIfExists('players');
        Schema::dropIfExists('event_teams');
        Schema::dropIfExists('teams');
    }
};
