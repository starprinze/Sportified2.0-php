<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Append-only: the table after every recorded result or recalculation, so past standings can always be shown.
        Schema::create('standing_snapshots', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('organisation_id')->constrained('organisations')->cascadeOnDelete();
            $table->uuid('event_id');
            $table->uuid('match_id')->nullable();          // the result that triggered it (null for a manual recalculation)
            $table->string('cause', 20);                   // result | correction | recalculation
            $table->json('rows');
            $table->timestamp('created_at')->useCurrent();

            $table->unique(['organisation_id', 'id']);
            $table->index(['event_id', 'created_at']);
            $table->foreign(['organisation_id', 'event_id'])->references(['organisation_id', 'id'])->on('events')->restrictOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('standing_snapshots');
    }
};
