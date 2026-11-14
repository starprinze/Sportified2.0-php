<?php

use Illuminate\Support\Facades\Route;

// The browser app is the separate React frontend. This service is API-only (see routes/api.php).
Route::get('/', fn () => response()->json(['name' => config('app.name'), 'api' => url('/api/v1')]));
