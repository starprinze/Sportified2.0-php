<?php

use Illuminate\Support\Facades\Route;

// All routes here are served under /api/v1 (see bootstrap/app.php).

Route::get('health', fn () => response()->json(['status' => 'ok']))->name('health');
