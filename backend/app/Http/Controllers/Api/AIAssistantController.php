<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Carbon\Carbon;
use App\Models\Notification;
use App\Events\NewNotification;

class AIAssistantController extends Controller
{
    private const DEFAULT_DURATION = 15;

    /*
    |--------------------------------------------------------------------------
    | GET ACTIVE SERVICES
    |--------------------------------------------------------------------------
    */

    public function services()
    {
        $services = DB::table('services')
            ->where('status', 'active')
            ->where('duration_minutes', '>', 0)
            ->orderBy('service_name')
            ->select(
                'service_id',
                'service_name',
                'description',
                'price',
                'duration_minutes'
            )
            ->get();

        return response()->json([
            'services' => $services
        ]);
    }

    /*
    |--------------------------------------------------------------------------
    | AI CHAT
    |--------------------------------------------------------------------------
    */

    public function chat(Request $request)
    {
        $validated = $request->validate([
            'message' => ['required', 'string', 'max:1000'],
            'service_id' => [
                'required',
                'integer',
                'exists:services,service_id'
            ],
        ]);

        $service = DB::table('services')
            ->where('service_id', $validated['service_id'])
            ->where('status', 'active')
            ->first();

        if (!$service) {
            return response()->json([
                'reply' => 'Please select an active dental service.'
            ], 422);
        }

        $duration = (int) $service->duration_minutes;

        if ($duration <= 0) {
            return response()->json([
                'reply' => 'The selected service has an invalid appointment duration.'
            ], 422);
        }

        $message = strtolower(trim($validated['message']));

        $patientId = $this->getPatientId();

        if (!$patientId) {
            return response()->json([
                'reply' => 'Patient account not found.'
            ], 404);
        }

        $date = $this->extractDate($message);

        if (!$date) {
            return response()->json([
                'reply' => 'What date would you prefer? You can say today, tomorrow, or provide a date like 2026-11-20.',
                'service' => $service
            ]);
        }

        if (Carbon::parse($date)->startOfDay()->lt(Carbon::today())) {
            return response()->json([
                'reply' => 'Sorry, that date has already passed. Please choose a future date.',
                'service' => $service
            ]);
        }

        /*
        |--------------------------------------------------------------------------
        | GET ACTUAL DENTIST SCHEDULES
        |--------------------------------------------------------------------------
        */

        $schedules = DB::table('schedules')
            ->join(
                'dentists',
                'schedules.dentist_id',
                '=',
                'dentists.dentist_id'
            )
            ->join(
                'users',
                'dentists.user_id',
                '=',
                'users.id'
            )
            ->where('schedules.available_date', $date)
            ->where('schedules.is_available', 1)
            ->select(
                'schedules.schedule_id',
                'schedules.dentist_id',
                'schedules.available_date',
                'schedules.start_time',
                'schedules.end_time',
                DB::raw("
                    TRIM(CONCAT(
                        COALESCE(users.first_name, ''),
                        ' ',
                        COALESCE(users.last_name, '')
                    )) AS dentist_name
                ")
            )
            ->orderBy('schedules.start_time')
            ->get();

        if ($schedules->isEmpty()) {
            return response()->json([
                'reply' => 'Sorry, there are no available dentist schedules on ' .
                    Carbon::parse($date)->format('F d, Y') .
                    '. Please choose another date.',
                'service' => $service
            ]);
        }

        $time = $this->extractTime($message);

        $isBookingRequest =
            str_contains($message, 'book') ||
            str_contains($message, 'reserve') ||
            str_contains($message, 'confirm');

        /*
        |--------------------------------------------------------------------------
        | IDENTIFY SELECTED DENTIST
        |--------------------------------------------------------------------------
        */

        $selectedSchedules = $schedules->filter(
            function ($schedule) use ($message) {
                $dentistName = strtolower(trim($schedule->dentist_name));

                return $dentistName !== '' &&
                    str_contains($message, $dentistName);
            }
        )->values();

        /*
        |--------------------------------------------------------------------------
        | GENERATE AVAILABLE SLOTS BASED ON SERVICE DURATION
        |--------------------------------------------------------------------------
        */

        $availableSlots = $this->generateAvailableSlots(
            $schedules,
            $date,
            $duration
        );

        /*
        |--------------------------------------------------------------------------
        | BOOK APPOINTMENT
        |--------------------------------------------------------------------------
        */

        if ($isBookingRequest && $time) {
            $matchingSlots = collect($availableSlots)
                ->filter(function ($slot) use ($time) {
                    return $slot['time'] === $time;
                })
                ->values();

            if ($selectedSchedules->isNotEmpty()) {
                $selectedDentistIds = $selectedSchedules
                    ->pluck('dentist_id')
                    ->unique()
                    ->values();

                $matchingSlots = $matchingSlots
                    ->whereIn('dentist_id', $selectedDentistIds)
                    ->values();
            }

            if ($matchingSlots->isEmpty()) {
                return response()->json([
                    'reply' => 'Sorry, that appointment time is not available for the selected service. Please choose one of the available times.',
                    'service' => $service
                ]);
            }

            if ($matchingSlots->count() > 1) {
                return response()->json([
                    'reply' => 'Several dentists are available at ' .
                        $time .
                        '. Please choose a dentist first.',
                    'service' => $service,
                    'available_slots' => $matchingSlots->values()
                ]);
            }

            $selectedSlot = $matchingSlots->first();

            return $this->bookAppointment(
                $patientId,
                $date,
                $time,
                $selectedSlot['schedule_id'],
                $selectedSlot['dentist_name'],
                $service->service_id,
                $duration
            );
        }

        /*
        |--------------------------------------------------------------------------
        | SHOW TIMES FOR SELECTED DENTIST
        |--------------------------------------------------------------------------
        */

        $wantsTimes =
            str_contains($message, 'view times') ||
            str_contains($message, 'show times') ||
            str_contains($message, 'available times') ||
            str_contains($message, 'what time');

        if (
            $selectedSchedules->isNotEmpty() &&
            ($wantsTimes || $isBookingRequest)
        ) {
            $selectedIds = $selectedSchedules
                ->pluck('schedule_id')
                ->values();

            $dentistSlots = collect($availableSlots)
                ->whereIn('schedule_id', $selectedIds)
                ->values();

            if ($dentistSlots->isEmpty()) {
                return response()->json([
                    'reply' => 'Sorry, all appointment times within this dentist schedule are already booked. Please choose another schedule.',
                    'service' => $service
                ]);
            }

            return response()->json([
                'reply' => 'Here are the available appointment times within the schedule of ' .
                    $selectedSchedules->first()->dentist_name .
                    '. The selected service, ' .
                    $service->service_name .
                    ', takes ' . $duration .
                    ' minutes. Choose your preferred time.',
                'service' => $service,
                'available_slots' => $dentistSlots
            ]);
        }

        /*
        |--------------------------------------------------------------------------
        | CHECK PREFERRED TIME
        |--------------------------------------------------------------------------
        */

        if ($time) {
            $matchingSlot = collect($availableSlots)
                ->first(function ($slot) use ($time) {
                    return $slot['time'] === $time;
                });

            if ($matchingSlot) {
                return response()->json([
                    'reply' => 'Good news! ' .
                        $matchingSlot['dentist_name'] .
                        ' is available at ' . $time .
                        '. The selected service takes ' . $duration .
                        ' minutes. To reserve this slot, say Book ' .
                        $matchingSlot['dentist_name'] .
                        ' on ' . $date . ' at ' . $time . '.',
                    'available' => true,
                    'service' => $service,
                    'available_slots' => [$matchingSlot]
                ]);
            }

            return response()->json([
                'reply' => 'Sorry, that time is not available for the selected service. Please choose from the available appointment times.',
                'service' => $service
            ]);
        }

        /*
        |--------------------------------------------------------------------------
        | SHOW ACTUAL DENTIST SCHEDULES
        |--------------------------------------------------------------------------
        */

        $scheduleCards = [];

        foreach ($schedules as $schedule) {
            $scheduleSlots = collect($availableSlots)
                ->where('schedule_id', $schedule->schedule_id)
                ->values();

            if ($scheduleSlots->isEmpty()) {
                continue;
            }

            $scheduleCards[] = [
                'type' => 'schedule',
                'schedule_id' => $schedule->schedule_id,
                'dentist_id' => $schedule->dentist_id,
                'dentist_name' => $schedule->dentist_name,
                'date' => $date,
                'start_time' => Carbon::parse($schedule->start_time)->format('h:i A'),
                'end_time' => Carbon::parse($schedule->end_time)->format('h:i A'),
                'available_count' => $scheduleSlots->count(),
                'duration_minutes' => $duration
            ];
        }

        if (empty($scheduleCards)) {
            return response()->json([
                'reply' => 'Sorry, all appointment times for this date are already booked. Please choose another date.',
                'service' => $service
            ]);
        }

        return response()->json([
            'reply' => 'Here are the dentist schedules available on ' .
                Carbon::parse($date)->format('F d, Y') .
                '. Your selected service is ' .
                $service->service_name .
                ' (' . $duration . ' minutes). Select a schedule to see its available appointment times.',
            'service' => $service,
            'available_slots' => $scheduleCards
        ]);
    }

    /*
    |--------------------------------------------------------------------------
    | CHECK APPOINTMENT OVERLAP
    |--------------------------------------------------------------------------
    */

    private function isSlotAvailable(
        $scheduleId,
        $date,
        Carbon $requestedStart,
        $requestedDuration
    ) {
        $requestedEnd = $requestedStart->copy()
            ->addMinutes($requestedDuration);

        $appointments = DB::table('appointments')
            ->leftJoin(
                'services',
                'appointments.service_id',
                '=',
                'services.service_id'
            )
            ->where('appointments.schedule_id', $scheduleId)
            ->where('appointments.appointment_date', $date)
            ->where('appointments.status', '!=', 'cancelled')
            ->select(
                'appointments.appointment_time',
                DB::raw(
                    'COALESCE(services.duration_minutes, ' .
                    self::DEFAULT_DURATION .
                    ') AS duration_minutes'
                )
            )
            ->get();

        foreach ($appointments as $appointment) {
            $existingStart = Carbon::parse(
                $date . ' ' . $appointment->appointment_time
            );

            $existingDuration = (int) $appointment->duration_minutes;

            $existingEnd = $existingStart->copy()
                ->addMinutes($existingDuration);

            if (
                $requestedStart->lt($existingEnd) &&
                $requestedEnd->gt($existingStart)
            ) {
                return false;
            }
        }

        return true;
    }

    /*
    |--------------------------------------------------------------------------
    | GENERATE AVAILABLE APPOINTMENT TIMES
    |--------------------------------------------------------------------------
    */

    private function generateAvailableSlots($schedules, $date, $duration)
    {
        $availableSlots = [];

        foreach ($schedules as $schedule) {
            $start = Carbon::parse(
                $date . ' ' . $schedule->start_time
            );

            $end = Carbon::parse(
                $date . ' ' . $schedule->end_time
            );

            $current = $start->copy();

            while (
                $current->copy()
                    ->addMinutes($duration)
                    ->lte($end)
            ) {
                $slotStart = $current->copy();

                if (
                    $this->isSlotAvailable(
                        $schedule->schedule_id,
                        $date,
                        $slotStart,
                        $duration
                    )
                ) {
                    $availableSlots[] = [
                        'type' => 'slot',
                        'schedule_id' => $schedule->schedule_id,
                        'dentist_id' => $schedule->dentist_id,
                        'dentist_name' => $schedule->dentist_name,
                        'date' => $date,
                        'time' => $current->format('h:i A'),
                        'time_value' => $current->format('H:i:s'),
                        'duration_minutes' => $duration
                    ];
                }

                $current->addMinutes($duration);
            }
        }

        return $availableSlots;
    }

    /*
    |--------------------------------------------------------------------------
    | BOOK APPOINTMENT
    |--------------------------------------------------------------------------
    */

    private function bookAppointment(
        $patientId,
        $date,
        $time,
        $scheduleId,
        $dentistName,
        $serviceId,
        $duration
    ) {
        try {
            $appointmentId = DB::transaction(function () use (
                $patientId,
                $date,
                $time,
                $scheduleId,
                $serviceId,
                $duration
            ) {
                $schedule = DB::table('schedules')
                    ->where('schedule_id', $scheduleId)
                    ->where('available_date', $date)
                    ->where('is_available', 1)
                    ->lockForUpdate()
                    ->first();

                if (!$schedule) {
                    return null;
                }

                $service = DB::table('services')
                    ->where('service_id', $serviceId)
                    ->where('status', 'active')
                    ->first();

                if (
                    !$service ||
                    (int) $service->duration_minutes !== (int) $duration
                ) {
                    return null;
                }

                $start = Carbon::parse(
                    $date . ' ' . $schedule->start_time
                );

                $end = Carbon::parse(
                    $date . ' ' . $schedule->end_time
                );

                $requested = Carbon::parse(
                    $date . ' ' . $time
                );

                $requestedEnd = $requested->copy()
                    ->addMinutes($duration);

                if (
                    $requested->lt($start) ||
                    $requestedEnd->gt($end)
                ) {
                    return null;
                }

                $minutes = $start->diffInMinutes($requested);

                if ($minutes % $duration !== 0) {
                    return null;
                }

                if (
                    !$this->isSlotAvailable(
                        $scheduleId,
                        $date,
                        $requested,
                        $duration
                    )
                ) {
                    return null;
                }

                return DB::table('appointments')->insertGetId([
                    'patient_id' => $patientId,
                    'service_id' => $serviceId,
                    'schedule_id' => $scheduleId,
                    'appointment_date' => $date,
                    'appointment_time' => $requested->format('H:i:s'),
                    'status' => 'pending',
                    'created_at' => now(),
                    'updated_at' => now(),
                ], 'appointment_id');
            });

            if (!$appointmentId) {
                return response()->json([
                    'reply' => 'Sorry, that time is no longer available. Please choose another available slot.'
                ], 409);
            }

            /*
            |--------------------------------------------------------------------------
            | NOTIFY STAFF
            |--------------------------------------------------------------------------
            */

            $staffUsers = DB::table('users')
                ->where('role', 'staff')
                ->get();

            foreach ($staffUsers as $staff) {
                $notification = Notification::create([
                    'user_id' => $staff->id,
                    'appointment_id' => $appointmentId,
                    'message' => 'A new appointment has been booked.',
                    'is_read' => false,
                ]);

                broadcast(new NewNotification($notification))->toOthers();
            }

            $appointment = DB::table('appointments')
                ->leftJoin(
                    'services',
                    'appointments.service_id',
                    '=',
                    'services.service_id'
                )
                ->where('appointments.appointment_id', $appointmentId)
                ->select(
                    'appointments.*',
                    'services.service_name',
                    'services.duration_minutes',
                    'services.price'
                )
                ->first();

            return response()->json([
                'success' => true,
                'reply' => 'Your appointment for ' .
                    $dentistName .
                    ' on ' .
                    Carbon::parse($date)->format('F d, Y') .
                    ' at ' .
                    Carbon::parse($time)->format('h:i A') .
                    ' has been successfully submitted! Your selected service takes ' .
                    $duration .
                    ' minutes. Your appointment status is PENDING. Please wait for clinic confirmation.',
                'appointment' => $appointment,
                'dentist_name' => $dentistName,
                'service' => [
                    'service_id' => $serviceId,
                    'duration_minutes' => $duration
                ]
            ]);

        } catch (\Throwable $e) {
            report($e);

            return response()->json([
                'reply' => 'Something went wrong while booking your appointment. Please try again.'
            ], 500);
        }
    }

    /*
    |--------------------------------------------------------------------------
    | GET PATIENT ID
    |--------------------------------------------------------------------------
    */

    private function getPatientId()
    {
        return DB::table('patients')
            ->where('user_id', auth()->id())
            ->value('patient_id');
    }

    /*
    |--------------------------------------------------------------------------
    | EXTRACT DATE
    |--------------------------------------------------------------------------
    */

    private function extractDate($message)
    {
        if (preg_match('/\b(\d{4}-\d{2}-\d{2})\b/', $message, $matches)) {
            try {
                $date = Carbon::createFromFormat(
                    '!Y-m-d',
                    $matches[1]
                );

                if (
                    !$date ||
                    $date->format('Y-m-d') !== $matches[1]
                ) {
                    return null;
                }

                return $date->format('Y-m-d');

            } catch (\Throwable $e) {
                return null;
            }
        }

        if (preg_match('/\btomorrow\b/', $message)) {
            return Carbon::tomorrow()->format('Y-m-d');
        }

        if (preg_match('/\btoday\b/', $message)) {
            return Carbon::today()->format('Y-m-d');
        }

        return null;
    }

    /*
    |--------------------------------------------------------------------------
    | EXTRACT TIME
    |--------------------------------------------------------------------------
    */

    private function extractTime($message)
    {
        if (preg_match(
            '/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i',
            $message,
            $matches
        )) {
            try {
                $hour = (int) $matches[1];

                $minute = isset($matches[2])
                    ? (int) $matches[2]
                    : 0;

                if (
                    $hour < 1 ||
                    $hour > 12 ||
                    $minute > 59
                ) {
                    return null;
                }

                return Carbon::createFromFormat(
                    '!g:i A',
                    $hour . ':' .
                    sprintf('%02d', $minute) . ' ' .
                    strtoupper($matches[3])
                )->format('h:i A');

            } catch (\Throwable $e) {
                return null;
            }
        }

        return null;
    }
}
