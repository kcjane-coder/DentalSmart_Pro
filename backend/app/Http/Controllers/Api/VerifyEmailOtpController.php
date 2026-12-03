<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;

class VerifyEmailOtpController extends Controller
{
    public function verify(Request $request)
    {
        $validated = $request->validate([
            'email' => ['required', 'email'],
            'otp' => ['required', 'digits:6'],
        ]);

        $email = strtolower($validated['email']);
        $key = 'verify-email-otp:' . $email;

        if (RateLimiter::tooManyAttempts($key, 5)) {
            return response()->json([
                'message' => 'Too many attempts. Please try again later.',
            ], 429);
        }

        RateLimiter::hit($key, 60);

        $user = DB::table('users')
            ->where('email', $email)
            ->first();

        if (!$user) {
            return response()->json([
                'message' => 'Invalid email or OTP.',
            ], 422);
        }

        if ($user->email_verified_at) {
            return response()->json([
                'message' => 'Your email is already verified.',
            ]);
        }

        $otpRecord = DB::table('email_otps')
            ->where('user_id', $user->id)
            ->first();

        if (!$otpRecord) {
            return response()->json([
                'message' => 'OTP not found. Please register again or request a new code.',
            ], 422);
        }

        if (now()->greaterThan($otpRecord->expires_at)) {
            return response()->json([
                'message' => 'Your OTP has expired. Please request a new code.',
            ], 422);
        }

        if ($otpRecord->attempts >= 5) {
            return response()->json([
                'message' => 'Too many incorrect attempts. Please request a new code.',
            ], 429);
        }

        if (!Hash::check($validated['otp'], $otpRecord->otp)) {
            DB::table('email_otps')
                ->where('user_id', $user->id)
                ->increment('attempts');

            return response()->json([
                'message' => 'Incorrect OTP. Please try again.',
            ], 422);
        }

        DB::transaction(function () use ($user) {
            DB::table('users')
                ->where('id', $user->id)
                ->update([
                    'email_verified_at' => now(),
                    'updated_at' => now(),
                ]);

            DB::table('email_otps')
                ->where('user_id', $user->id)
                ->delete();
        });

        RateLimiter::clear($key);

        return response()->json([
            'message' => 'Email verified successfully! You can now log in.',
            'email_verified' => true,
        ], 200);
    }
}
