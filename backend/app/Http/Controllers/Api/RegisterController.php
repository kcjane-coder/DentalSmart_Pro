<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Models\Patient;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rules\Password;
use App\Models\Notification;
use App\Events\NewNotification;

class RegisterController extends Controller
{
    public function register(Request $request)
    {
    $validated = $request->validate([
    'first_name' => ['required', 'string', 'max:255'],
    'last_name' => ['required', 'string', 'max:255'],

    'email' => [
        'nullable',
        'required_without:phone_number',
        'email',
        'max:255',
        'unique:users,email',
    ],

    'phone_number' => [
        'nullable',
        'required_without:email',
        'string',
        'regex:/^09\d{9}$/',
        'unique:users,phone_number',
    ],

    'gender' => ['required', 'string', 'in:Male,Female,Prefer not to say'],
    'date_of_birth' => ['required', 'date', 'before:today'],
    'password' => ['required', 'confirmed', Password::defaults()],
]);

        $user = DB::transaction(function () use ($validated) {

            // Create user account
        $user = User::create([
            'first_name' => $validated['first_name'],
            'last_name' => $validated['last_name'],
            'email' => $validated['email'] ?? null,
            'phone_number' => $validated['phone_number'] ?? null,
            'gender' => $validated['gender'],
            'date_of_birth' => $validated['date_of_birth'],
            'password' => Hash::make($validated['password']),
            'role' => 'patient',
        ]);
            // Create patient profile
           Patient::create([
            'user_id' => $user->id,
            'name' => $user->first_name.' '.$user->last_name,
            'contact' => $user->phone_number,
            'gender' => $validated['gender'],
            'date_of_birth' => $validated['date_of_birth'],
        ]);

            return $user;
        });

        // Create welcome notification
        $notification = Notification::create([
            'user_id' => $user->id,
            'appointment_id' => null,
            'message' => 'Welcome to DentalSmart! Your account has been successfully created.',
            'is_read' => false,
        ]);

        // Broadcast welcome notification
        broadcast(new NewNotification($notification));

        // Generate Sanctum authentication token
        $token = $user->createToken('DentalSmart')->plainTextToken;

        return response()->json([
            'message' => 'Account registered successfully!',
            'token' => $token,
            'user' => [
                'id' => $user->id,
                'first_name' => $user->first_name,
                'last_name' => $user->last_name,
                'email' => $user->email,
                'phone_number' => $user->phone_number,
                'role' => $user->role,
            ],
        ], 201);
    }
}
