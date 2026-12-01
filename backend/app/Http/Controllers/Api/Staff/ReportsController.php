<?php

namespace App\Http\Controllers\Api\Staff;

use App\Http\Controllers\Controller;
use App\Models\Appointment;
use App\Models\Patient;
use App\Models\Dentist;
use Illuminate\Http\Request;

class ReportsController extends Controller
{
    public function index(Request $request)
    {
        $request->validate([
            'type' => 'required|in:appointments,patients,dentists',
            'start_date' => 'nullable|date',
            'end_date' => 'nullable|date|after_or_equal:start_date',
            'status' => 'nullable|in:all,pending,approved,completed,cancelled',
        ]);

        $type = $request->type;

        // APPOINTMENTS REPORT
        if ($type === 'appointments') {

            $query = Appointment::with(['patient', 'dentist']);

            if ($request->start_date) {
                $query->whereDate(
                    'appointment_date',
                    '>=',
                    $request->start_date
                );
            }

            if ($request->end_date) {
                $query->whereDate(
                    'appointment_date',
                    '<=',
                    $request->end_date
                );
            }

            if ($request->status && $request->status !== 'all') {
                $query->where('status', $request->status);
            }

            $reports = $query->orderBy('appointment_date', 'desc')
                ->get()
                ->map(function ($appointment) {
                    return [
                        'appointment_id' => $appointment->appointment_id,
                        'patient_name' => $appointment->patient?->name ?? 'N/A',
                        'dentist_name' => $appointment->dentist?->name ?? 'N/A',
                        'appointment_date' => $appointment->appointment_date,
                        'appointment_time' => $appointment->appointment_time,
                        'status' => $appointment->status,
                        'reason' => $appointment->reason,
                    ];
                });
        }

        // PATIENTS REPORT
        elseif ($type === 'patients') {

            $reports = Patient::with('user')
                ->orderBy('patient_id', 'desc')
                ->get()
                ->map(function ($patient) {
                    return [
                        'patient_id' => $patient->patient_id,
                        'name' => $patient->name,
                        'contact' => $patient->contact,
                        'gender' => $patient->gender,
                        'date_of_birth' => $patient->date_of_birth,
                    ];
                });
        }

        // DENTISTS REPORT
        else {

            $reports = Dentist::with('user')
                ->orderBy('dentist_id', 'desc')
                ->get()
                ->map(function ($dentist) {
                    return [
                        'dentist_id' => $dentist->dentist_id,
                        'name' => $dentist->name,
                        'specialization' => $dentist->specialization,
                        'contact' => $dentist->contact,
                        'bio' => $dentist->bio,
                    ];
                });
        }

        return response()->json([
            'message' => 'Report generated successfully.',
            'reports' => $reports,
        ]);
    }
}
