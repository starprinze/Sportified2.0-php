<?php

use App\Modules\Events\SportsRegistry;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Global registry (not tenant-owned): every organisation chooses from the same sports.
        Schema::create('sports', function (Blueprint $table) {
            $table->string('key', 40)->primary();
            $table->string('name', 80);
            $table->string('icon', 16)->nullable();
            $table->string('category', 16)->default('team');
            $table->boolean('allows_draw')->default(false);
            $table->string('score_label', 40)->default('Points');
            $table->string('period_label', 40)->default('Period');
            $table->unsignedTinyInteger('periods')->default(1);
            $table->boolean('has_overtime')->default(false);
            $table->boolean('has_penalties')->default(false);
            $table->string('winner_by', 8)->default('higher');
            $table->json('standings_points');
            $table->json('tie_breakers');
            $table->json('event_types');
            $table->boolean('active')->default(true);
            $table->timestamps();
        });

        SportsRegistry::sync();
    }

    public function down(): void
    {
        Schema::dropIfExists('sports');
    }
};
