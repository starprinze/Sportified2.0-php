<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('media_items', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('organisation_id')->constrained('organisations')->cascadeOnDelete();
            $table->uuid('event_id');
            $table->string('kind', 6)->default('image');            // image | video
            $table->string('url', 600);
            $table->string('thumbnail_url', 600)->nullable();
            $table->string('public_id', 300);                       // Cloudinary public id (always inside this event's folder)
            $table->string('caption', 300)->nullable();
            $table->unsignedInteger('width')->nullable();
            $table->unsignedInteger('height')->nullable();
            $table->uuid('created_by')->nullable();
            $table->timestamp('created_at')->useCurrent();

            $table->unique(['organisation_id', 'id']);
            $table->unique(['organisation_id', 'public_id']);       // the same upload cannot be registered twice
            $table->index(['event_id', 'created_at']);
            $table->foreign(['organisation_id', 'event_id'])->references(['organisation_id', 'id'])->on('events')->restrictOnDelete();
        });

        // One optional YouTube embed per match. The status is set by an organiser; it is never read from YouTube.
        Schema::create('live_streams', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('organisation_id')->constrained('organisations')->cascadeOnDelete();
            $table->uuid('event_id');
            $table->uuid('match_id');
            $table->string('youtube_video_id', 11);
            $table->string('youtube_url', 100);
            $table->string('status', 10)->default('scheduled');     // scheduled | live | offline | ended
            $table->boolean('is_enabled')->default(false);
            $table->uuid('created_by')->nullable();
            $table->timestamp('created_at', 6)->useCurrent();
            $table->timestamp('updated_at', 6)->useCurrent();       // microsecond precision: also the optimistic-concurrency token

            $table->unique(['organisation_id', 'id']);
            $table->unique('match_id');                              // at most one stream per match
            $table->index(['event_id', 'is_enabled']);
            $table->foreign(['organisation_id', 'event_id'])->references(['organisation_id', 'id'])->on('events')->restrictOnDelete();
            $table->foreign(['organisation_id', 'match_id'])->references(['organisation_id', 'id'])->on('matches')->cascadeOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('live_streams');
        Schema::dropIfExists('media_items');
    }
};
