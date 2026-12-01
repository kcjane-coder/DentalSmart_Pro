<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Models\Patient;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Laravel\Socialite\Facades\Socialite;
use Throwable;

class GoogleAuthController extends Controller
{
    // ========================================
    // REDIRECT USER TO GOOGLE
    // ========================================

    public function redirect()
    {
        return Socialite::driver('google')->redirect();
    }


    // ========================================
    // HANDLE GOOGLE CALLBACK
    // ========================================

    public function callback()
    {
        $frontend = rtrim(
            env('FRONTEND_URL', 'http://localhost:5173'),
            '/'
        );

        try {

            // Get Google authenticated user
            $googleUser = Socialite::driver('google')->user();

            $email = $googleUser->getEmail();
            $googleId = $googleUser->getId();

            // Check Google email verification
            $verified = filter_var(
                $googleUser->user['email_verified']
                    ?? $googleUser->user['verified_email']
                    ?? false,
                FILTER_VALIDATE_BOOLEAN
            );

            if (!$email || !$googleId || !$verified) {
                return redirect(
                    $frontend . '/Login?google_error=' .
                    urlencode('Google email verification failed.')
                );
            }


            // ========================================
            // FIND EXISTING USER
            // ========================================

            $user = User::where('google_id', $googleId)
                ->orWhere('email', $email)
                ->first();


            // ========================================
            // PATIENT-ONLY GOOGLE LOGIN
            // ========================================

            if ($user && $user->role !== 'patient') {
                return redirect(
                    $frontend . '/Login?google_error=' .
                    urlencode(
                        'Google login is available for patients only.'
                    )
                );
            }


            // ========================================
            // GET GOOGLE ACCOUNT NAME
            // ========================================

            $fullName = trim($googleUser->getName() ?? '');

            $parts = preg_split('/\s+/', $fullName, 2);

            $firstName = $parts[0] ?? 'Google';
            $lastName = $parts[1] ?? 'Patient';


            // ========================================
            // CREATE OR UPDATE USER
            // ========================================

            DB::transaction(function () use (
                &$user,
                $firstName,
                $lastName,
                $email,
                $googleId
            ) {

                if (!$user) {

                    // Create new patient account
                    $user = User::create([
                        'first_name' => $firstName,
                        'last_name' => $lastName,
                        'email' => $email,
                        'password' => Hash::make(Str::random(40)),
                        'role' => 'patient',
                        'google_id' => $googleId,
                        'email_verified_at' => now(),
                    ]);

                } else {

                    // Prevent linking another Google account
                    if (
                        $user->google_id &&
                        $user->google_id !== $googleId
                    ) {
                        throw new \RuntimeException(
                            'This account is linked to another Google account.'
                        );
                    }

                    $user->google_id = $googleId;

                    if (!$user->email_verified_at) {
                        $user->email_verified_at = now();
                    }

                    $user->save();
                }


                // ========================================
                // CREATE PATIENT RECORD
                // ========================================

                Patient::firstOrCreate(
                    [
                        'user_id' => $user->id,
                    ],
                    [
                        'name' => trim(
                            $user->first_name . ' ' . $user->last_name
                        ),
                        'contact' => null,
                        'gender' => null,
                        'date_of_birth' => null,
                    ]
                );

            });


            // ========================================
            // GENERATE TEMPORARY LOGIN CODE
            // ========================================

            $code = Str::random(64);

            Cache::put(
                'google_login_code:' . $code,
                $user->id,
                now()->addMinutes(2)
            );


            // ========================================
            // REDIRECT TO REACT CALLBACK
            // ========================================

            $callbackUrl = $frontend . '/google/callback?' . http_build_query([
            'code' => $code,
        ]);

        \Log::info('Google login redirect generated', [
            'frontend' => $frontend,
            'callback_url' => $frontend . '/google/callback',
            'code_generated' => !empty($code),
        ]);

        return redirect()->away($callbackUrl);

        } catch (Throwable $e) {

            // Save actual error in Laravel log
            report($e);

            $errorMessage = $e instanceof \RuntimeException
                ? $e->getMessage()
                : 'Google authentication failed. Please try again.';

            return redirect(
                $frontend . '/Login?google_error=' .
                urlencode($errorMessage)
            );
        }
    }


    // ========================================
    // EXCHANGE TEMPORARY CODE FOR TOKEN
    // ========================================

    public function exchange(Request $request)
    {
        $validated = $request->validate([
            'code' => ['required', 'string', 'size:64'],
        ]);


        // Retrieve and delete temporary code
        $userId = Cache::pull(
            'google_login_code:' . $validated['code']
        );

        if (!$userId) {
            return response()->json([
                'message' => 'Invalid or expired Google login code.',
            ], 401);
        }


        // ========================================
        // FIND USER
        // ========================================

        $user = User::find($userId);

        if (!$user || $user->role !== 'patient') {
            return response()->json([
                'message' => 'Unable to authenticate patient account.',
            ], 401);
        }


        // ========================================
        // VERIFY PATIENT RECORD
        // ========================================

        $patient = Patient::where('user_id', $user->id)->first();

        if (!$patient) {
            return response()->json([
                'message' => 'Patient record was not found.',
            ], 404);
        }


        // ========================================
        // GENERATE SANCTUM TOKEN
        // ========================================

        $token = $user->createToken('google-login')->plainTextToken;


        // ========================================
        // RETURN USER INFORMATION
        // ========================================

        return response()->json([
            'message' => 'Google login successful.',
            'token' => $token,
            'user' => $user,
        ]);
    }
}
