
<?php

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Storage;

// ========================================
// CONTROLLERS
// ========================================

// Patient / Dentist / Appointment / Schedule
use App\Http\Controllers\PatientController;
use App\Http\Controllers\DentistController;
use App\Http\Controllers\AppointmentController;
use App\Http\Controllers\ScheduleController;
use App\Http\Controllers\NotificationController;
use App\Http\Controllers\PostController;
use App\Http\Controllers\PostInteractionController;
use App\Http\Controllers\DiscountController;

// Authentication
use App\Http\Controllers\Api\LoginController;
use App\Http\Controllers\Api\RegisterController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\GoogleAuthController;
use App\Http\Controllers\Api\VerifyEmailOtpController;

// Forgot Password
use App\Http\Controllers\Api\ForgotPasswordController;

// AI Appointment Assistant
use App\Http\Controllers\Api\AIAssistantController;

// Admin
use App\Http\Controllers\AdminUserController;
use App\Http\Controllers\AdminDentistController;
use App\Http\Controllers\AdminStaffController;
use App\Http\Controllers\AdminPatientController;

// Staff
use App\Http\Controllers\StaffPatientController;
use App\Http\Controllers\Api\Staff\ReportsController;
use App\Http\Controllers\Api\Staff\ServiceController;


// ========================================
// PUBLIC ROUTES
// ========================================

// REGISTRATION
Route::post('/register', [
    RegisterController::class,
    'register'
]);

// GOOGLE AUTHENTICATION
Route::post('/google/exchange', [
    GoogleAuthController::class,
    'exchange'
]);



Route::post(
    '/verify-email-otp',
    [VerifyEmailOtpController::class, 'verify']
)->middleware('throttle:10,1');

Route::post('/register/verify-otp', [
    RegisterController::class,
    'verifyOtp'
]);



Route::post('/ai-chat', [AIAssistantController::class, 'aiChat']);

// LOGIN
Route::post('/login', [
    LoginController::class,
    'login'
]);

// FORGOT PASSWORD
Route::post('/forgot-password', [
    ForgotPasswordController::class,
    'sendResetLink'
]);


// ========================================
// AUTHENTICATED ROUTES
// ========================================

Route::middleware('auth:sanctum')->group(function () {

    // ========================================
    // AUTHENTICATED USER
    // ========================================

    Route::get('/user', function (Request $request) {
        return response()->json([
            'user' => $request->user()
        ]);
    });


    // ========================================
    // PROFILE
    // ========================================

    Route::get('/profile', function (Request $request) {
        return response()->json([
            'user' => $request->user()
        ]);
    });

    // UPDATE PROFILE
    Route::put('/profile', function (Request $request) {

        $validated = $request->validate([
            'first_name' => 'required|string|max:255',
            'last_name' => 'required|string|max:255',
            'phone_number' => 'nullable|string|max:20',
            'gender' => 'nullable|string|max:30',
            'date_of_birth' => 'nullable|date',
        ]);

        $user = $request->user();

        $user->first_name = $validated['first_name'];
        $user->last_name = $validated['last_name'];
        $user->phone_number = $validated['phone_number'] ?? null;
        $user->gender = $validated['gender'] ?? null;
        $user->date_of_birth = $validated['date_of_birth'] ?? null;

        $user->save();

        return response()->json([
            'message' => 'Profile updated successfully!',
            'user' => $user->fresh()
        ]);
    });

    // UPLOAD / CHANGE PROFILE PHOTO
    Route::post('/profile/photo', function (Request $request) {

        $request->validate([
            'profile_photo' => 'required|image|mimes:jpg,jpeg,png,webp|max:5120',
        ]);

        $user = $request->user();

        $path = $request->file('profile_photo')
            ->store('profile-photos', 'public');

        if (!$path) {
            return response()->json([
                'message' => 'Unable to upload profile picture.'
            ], 500);
        }

        if ($user->profile_photo_path) {
            Storage::disk('public')->delete(
                $user->profile_photo_path
            );
        }

        $user->profile_photo_path = $path;
        $user->save();

        return response()->json([
            'message' => 'Profile picture updated successfully!',
            'user' => $user->fresh()
        ]);
    });

    // CHANGE PASSWORD
    Route::post('/change-password', [
        AuthController::class,
        'changePassword'
    ]);

    // LOGOUT
    Route::post('/logout', [
        AuthController::class,
        'logout'
    ]);


    // ========================================
    // GENERAL APPOINTMENT ROUTES
    // Used by Dentist Dashboard and other
    // authenticated appointment operations.
    // ========================================

    Route::apiResource(
        'appointments',
        AppointmentController::class
    );


    // ========================================
    // AI APPOINTMENT ASSISTANT - PATIENT ONLY
    // ========================================

    Route::middleware('role:patient')->group(function () {

        Route::get('/ai-services', [
            AIAssistantController::class,
            'services'
        ]);

        Route::post('/ai-book-assistant', [
            AIAssistantController::class,
            'chat'
        ]);
    });


    // ========================================
    // PATIENT ROUTES
    // ========================================

    Route::middleware('role:patient')
        ->prefix('patient')
        ->group(function () {

            // APPOINTMENTS
            Route::get('/appointments', [
                AppointmentController::class,
                'index'
            ]);

            Route::post('/appointments', [
                AppointmentController::class,
                'store'
            ]);

            Route::get('/appointments/{appointment}', [
                AppointmentController::class,
                'show'
            ]);

            // PATIENT POSTS
            Route::get('/posts', [
                PostController::class,
                'index'
            ]);

            // LIKE / UNLIKE POST
            Route::post('/posts/{postId}/like', [
                PostInteractionController::class,
                'toggleLike'
            ]);

            // GET COMMENTS
            Route::get('/posts/{postId}/comments', [
                PostInteractionController::class,
                'comments'
            ]);

            // ADD COMMENT
            Route::post('/posts/{postId}/comments', [
                PostInteractionController::class,
                'storeComment'
            ]);

            // DELETE COMMENT
            Route::delete('/posts/{postId}/comments/{commentId}', [
                PostInteractionController::class,
                'deleteComment'
            ]);
        });


    // ========================================
    // DENTIST ROUTES
    // ========================================

    Route::middleware('role:dentist')
        ->prefix('dentist')
        ->group(function () {

            Route::get('/dashboard', [
                AppointmentController::class,
                'dentistDashboard'
            ]);

            Route::get('/patients', [
                AppointmentController::class,
                'dentistPatients'
            ]);

            Route::apiResource(
                'schedules',
                ScheduleController::class
            );
        });


    // ========================================
    // STAFF ROUTES
    // ========================================

    Route::middleware('role:staff')
        ->prefix('staff')
        ->group(function () {

            // SCHEDULES
            Route::get('/schedules', [
                ScheduleController::class,
                'staffIndex'
            ]);

            // APPOINTMENTS
            Route::apiResource(
                'appointments',
                AppointmentController::class
            );

            // PATIENTS
            Route::get('/patients', [
                StaffPatientController::class,
                'index'
            ]);

            Route::post('/patients', [
                StaffPatientController::class,
                'store'
            ]);

            Route::get('/patients/{id}', [
                StaffPatientController::class,
                'show'
            ]);

            // POSTS
            Route::get('/posts', [
                PostController::class,
                'index'
            ]);

            Route::post('/posts', [
                PostController::class,
                'store'
            ]);

            Route::get('/posts/{postId}', [
                PostController::class,
                'show'
            ]);

            Route::put('/posts/{postId}', [
                PostController::class,
                'update'
            ]);

            Route::patch('/posts/{postId}', [
                PostController::class,
                'update'
            ]);

            Route::post('/posts/{postId}/archive', [
                PostController::class,
                'archive'
            ]);

            // ARCHIVED POSTS
            Route::get('/archived-posts', [
                PostController::class,
                'archived'
            ]);

            Route::post('/archived-posts/{postId}/restore', [
                PostController::class,
                'restore'
            ]);

            Route::delete('/archived-posts/{postId}', [
                PostController::class,
                'forceDelete'
            ]);

            // REPORTS
            Route::get('/reports', [
                ReportsController::class,
                'index'
            ]);

            // SERVICES
            Route::apiResource(
                'services',
                ServiceController::class
            );

            // DISCOUNTS / PROMOTIONS

            Route::get('/discounts/options', [
                DiscountController::class,
                'options'
            ]);

            Route::apiResource(
                'discounts',
                DiscountController::class
            );
        });


    // ========================================
    // ADMIN ROUTES
    // ========================================

    Route::middleware('role:admin')
        ->prefix('admin')
        ->group(function () {

            // USERS
            Route::get('/users', [
                AdminUserController::class,
                'index'
            ]);

            Route::get('/users/{id}', [
                AdminUserController::class,
                'show'
            ]);

            // DENTISTS
            Route::get('/dentists', [
                AdminDentistController::class,
                'index'
            ]);

            Route::get('/dentists/{id}', [
                AdminDentistController::class,
                'show'
            ]);

            Route::post('/dentists', [
                AdminDentistController::class,
                'store'
            ]);

            // STAFF
            Route::get('/staff', [
                AdminStaffController::class,
                'index'
            ]);

            Route::post('/staff', [
                AdminStaffController::class,
                'store'
            ]);

            // PATIENTS
            Route::get('/patients', [
                StaffPatientController::class,
                'index'
            ]);

            Route::post('/patients', [
                StaffPatientController::class,
                'store'
            ]);

            Route::get('/patients/{id}', [
                StaffPatientController::class,
                'show'
            ]);

            // DASHBOARD STATISTICS
            Route::get('/dashboard-stats', [
                AdminUserController::class,
                'dashboardStats'
            ]);
        });


    // ========================================
    // NOTIFICATIONS
    // ========================================

    Route::get('/notifications', [
        NotificationController::class,
        'index'
    ]);

    Route::put('/notifications/{id}/read', [
        NotificationController::class,
        'markAsRead'
    ]);

    Route::patch('/notifications/read-all', [
        NotificationController::class,
        'markAllAsRead'
    ]);

});
