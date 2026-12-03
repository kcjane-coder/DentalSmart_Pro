<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Models\Patient;
use App\Models\Notification;
use App\Events\NewNotification;
use App\Mail\EmailOtpMail;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\Rules\Password;

class RegisterController extends Controller
{
    public function register(Request $request)
    {
        $validated = $request->validate([
            'first_name' => ['required', 'string', 'max:255'],
            'last_name' => ['required', 'string', 'max:255'],

            // Email is required for OTP verification
            'email' => [
                'required',
                'email',
                'max:255',
                'unique:users,email',
            ],

            'phone_number' => [
                'nullable',
                'string',
                'regex:/^09\d{9}$/',
                'unique:users,phone_number',
            ],

            'gender' => [
                'required',
                'string',
                'in:Male,Female,Prefer not to say',
            ],

            'date_of_birth' => [
                'required',
                'date',
                'before:today',
            ],

            'password' => [
                'required',
                'confirmed',
                Password::defaults(),
            ],
        ]);

        $email = strtolower($validated['email']);

        // Generate a 6-digit OTP
        $otp = (string) random_int(100000, 999999);

        // Create user, patient profile, and OTP record
        $user = DB::transaction(function () use (
            $validated,
            $email,
            $otp
        ) {
            $user = User::create([
                'first_name' => $validated['first_name'],
                'last_name' => $validated['last_name'],
                'email' => $email,
                'phone_number' => $validated['phone_number'] ?? null,
                'gender' => $validated['gender'],
                'date_of_birth' => $validated['date_of_birth'],
                'password' => Hash::make($validated['password']),
                'role' => 'patient',
            ]);

            // Create patient profile
            Patient::create([
                'user_id' => $user->id,
                'name' => $user->first_name . ' ' . $user->last_name,
                'contact' => $user->phone_number,
                'gender' => $validated['gender'],
                'date_of_birth' => $validated['date_of_birth'],
            ]);

            // Save hashed OTP
            DB::table('email_otps')->updateOrInsert(
                ['user_id' => $user->id],
                [
                    'otp' => Hash::make($otp),
                    'expires_at' => now()->addMinutes(5),
                    'attempts' => 0,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]
            );

            return $user;
        });

        // Send OTP email after database transaction
        try {
            Mail::to($user->email)->send(
                new EmailOtpMail($otp)
            );
        } catch (\Throwable $e) {
            Log::error('DentalSmart OTP email failed', [
                'user_id' => $user->id,
                'error' => $e->getMessage(),
            ]);

            return response()->json([
                'message' => 'Your account was created, but the OTP email could not be sent. Please contact support.',
                'email' => $user->email,
            ], 500);
        }

        // Create welcome notification
        $notification = Notification::create([
            'user_id' => $user->id,
            'appointment_id' => null,
            'message' => 'Welcome to DentalSmart! Your account has been successfully created.',
            'is_read' => false,
        ]);

        // Broadcast welcome notification
        broadcast(new NewNotification($notification));

        // Do NOT create a Sanctum token yet.
        // Patient must verify email before logging in.

        return response()->json([
            'message' => 'Registration successful! Please check your email for the 6-digit OTP.',
            'email' => $user->email,
            'email_verified' => false,
        ], 201);
    }
}
