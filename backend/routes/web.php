
<?php

use Illuminate\Support\Facades\Route;
use App\Http\Controllers\GoogleAuthController;

// ========================================
// GOOGLE AUTHENTICATION
// ========================================

// Redirect user to Google
Route::get('/auth/google', [
    GoogleAuthController::class,
    'redirect'
])->name('google.redirect');

// Handle Google authentication callback
Route::get('/auth/google/callback', [
    GoogleAuthController::class,
    'callback'
])->name('google.callback');
