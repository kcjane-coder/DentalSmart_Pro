<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\RateLimiter;

class ForgotPasswordController extends Controller
{
    public function sendResetLink(Request $request)
    {
        $validated = $request->validate([
            'email' => ['required', 'email'],
        ]);

        $email = strtolower(trim($validated['email']));

        $user = User::where('email', $email)->first();

        if (!$user) {
            return response()->json([
                'message' => 'If this email is registered, a verification code will be sent.'
            ]);
        }

        $key = 'password-reset:' . $email;

        if (RateLimiter::tooManyAttempts($key, 3)) {
            return response()->json([
                'message' => 'Too many requests. Please try again later.'
            ], 429);
        }

        RateLimiter::hit($key, 60);

        $otp = (string) random_int(100000, 999999);

        DB::table('password_reset_otps')->updateOrInsert(
            ['email' => $email],
            [
                'otp_hash' => Hash::make($otp),
                'expires_at' => now()->addMinutes(5),
                'created_at' => now(),
            ]
        );

        try {
            Mail::raw(
                "Your DentalSmart password reset code is: {$otp}\n\n"
                . "This code expires in 5 minutes.",
                function ($message) use ($email) {
                    $message->to($email)
                        ->subject('DentalSmart Password Reset');
                }
            );
        } catch (\Throwable $e) {
            report($e);

            return response()->json([
                'message' => 'Unable to send the verification email.'
            ], 500);
        }

        return response()->json([
            'message' => 'If this email is registered, a verification code will be sent.'
        ]);
    }
}