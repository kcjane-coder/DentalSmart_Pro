<?php

namespace App\Http\Controllers;

use App\Models\Patient;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rules\Password;

class StaffPatientController extends Controller
{
    // ========================================
    // LOAD ALL PATIENTS
    // ========================================

    public function index()
    {
        $patients = Patient::with('user')
            ->latest('patient_id')
            ->get();

        return response()->json([
            'patients' => $patients
        ]);
    }

    // ========================================
    // CREATE PATIENT
    // ========================================

    public function store(Request $request)
    {
        $validated = $request->validate([
            'first_name' => 'required|string|max:255',
            'last_name' => 'required|string|max:255',
            'email' => 'required|email|unique:users,email',
            'phone_number' => 'nullable|string|max:20',
            'gender' => 'required|string|in:Male,Female,Prefer not to say',
            'date_of_birth' => 'required|date|before:today',
            'password' => [
                'required',
                'confirmed',
                Password::defaults()
            ],
        ]);

        $patient = DB::transaction(function () use ($validated) {

            $user = User::create([
                'first_name' => $validated['first_name'],
                'last_name' => $validated['last_name'],
                'email' => $validated['email'],
                'phone_number' => $validated['phone_number'] ?? null,
                'password' => Hash::make($validated['password']),
                'role' => 'patient',
            ]);

            return Patient::create([
                'user_id' => $user->id,
                'name' => $user->first_name . ' ' . $user->last_name,
                'contact' => $user->phone_number,
                'gender' => $validated['gender'],
                'date_of_birth' => $validated['date_of_birth'],
            ]);
        });

        return response()->json([
            'message' => 'Patient created successfully.',
            'patient' => $patient->load('user')
        ], 201);
    }

    // ========================================
    // VIEW SINGLE PATIENT
    // ========================================

    public function show($id)
    {
        $patient = Patient::with('user')
            ->where('patient_id', $id)
            ->firstOrFail();

        return response()->json([
            'patient' => $patient
        ]);
    }
}