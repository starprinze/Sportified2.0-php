<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('seasons', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('organisation_id')->constrained('organisations')->cascadeOnDelete();
            $table->string('name', 120);
            $table->date('starts_on')->nullable();
            $table->date('ends_on')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->unique(['organisation_id', 'id']);
            $table->unique(['organisation_id', 'name']);
        });

        Schema::create('competitions', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('organisation_id')->constrained('organisations')->cascadeOnDelete();
            $table->string('sport_key', 40);
            $table->string('name', 150);
            $table->string('slug', 100);
            $table->text('description')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->foreign('sport_key')->references('key')->on('sports')->restrictOnDelete();
            $table->unique(['organisation_id', 'id']);
            $table->unique(['organisation_id', 'slug']);
        });

        // One edition / tournament. Rows are never hard-deleted by the API (history), only soft-deleted when they have none.
        Schema::create('events', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('organisation_id')->constrained('organisations')->cascadeOnDelete();
            $table->uuid('competition_id')->nullable();
            $table->uuid('season_id')->nullable();
            $table->string('sport_key', 40);
            $table->string('name', 150);
            $table->string('slug', 100);
            $table->text('description')->nullable();
            $table->date('start_date');
            $table->date('end_date');
            // upcoming | ongoing | completed | archived
            $table->string('status', 16)->default('upcoming');
            // single_elim | double_elim | round_robin | league | group_knockout | swiss | custom
            $table->string('format', 24)->default('single_elim');
            // draft (organisation only) | public (listed) | unlisted (reachable by link)
            $table->string('visibility', 12)->default('draft');
            $table->timestamp('published_at')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->foreign('sport_key')->references('key')->on('sports')->restrictOnDelete();
            $table->unique(['organisation_id', 'id']);
            $table->unique(['organisation_id', 'slug']);
            // A competition/season of ANOTHER organisation cannot be referenced (composite keys, nullable columns are not checked).
            $table->foreign(['organisation_id', 'competition_id'])->references(['organisation_id', 'id'])->on('competitions')->restrictOnDelete();
            $table->foreign(['organisation_id', 'season_id'])->references(['organisation_id', 'id'])->on('seasons')->restrictOnDelete();
            $table->index(['organisation_id', 'status']);
            $table->index(['visibility', 'status', 'start_date']); // public listing
        });

        Schema::create('platform_settings', function (Blueprint $table) {
            $table->string('key', 80)->primary();
            $table->text('value')->nullable();
            $table->boolean('is_public')->default(false);
            $table->foreignUuid('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('platform_settings');
        Schema::dropIfExists('events');
        Schema::dropIfExists('competitions');
        Schema::dropIfExists('seasons');
    }
};
