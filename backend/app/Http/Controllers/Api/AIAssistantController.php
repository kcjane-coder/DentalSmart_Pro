<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Carbon\Carbon;
use App\Models\Notification;
use App\Events\NewNotification;

class AIAssistantController extends Controller
{
    private const DEFAULT_DURATION = 15;
    private const TIMEZONE = 'Asia/Manila';

    private const MORNING_START = '09:00:00';
    private const MORNING_END = '12:00:00';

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
    | REPohive AI CHAT - WITH DATABASE CONTEXT
    |--------------------------------------------------------------------------
    | General dental questions and real DentalSmart service information.
    | Appointment booking remains in chat().
    */
    public function aiChat(Request $request)
    {
        $validated = $request->validate([
            'message' => ['required', 'string', 'max:1000'],
            'history' => ['nullable', 'array', 'max:12'],
            'history.*.role' => ['required', 'in:user,assistant'],
            'history.*.text' => ['required', 'string', 'max:2000'],
            'service_id' => ['nullable', 'integer'],
        ]);

        $apiKey = config('services.repohive.key');

        if (!$apiKey) {
            return response()->json([
                'reply' => 'The AI service is not configured. Please contact the administrator.',
            ], 500);
        }

        try {
            /*
            |--------------------------------------------------------------------------
            | GET REAL ACTIVE SERVICES FROM DATABASE
            |--------------------------------------------------------------------------
            */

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

            /*
            |--------------------------------------------------------------------------
            | GET SELECTED SERVICE, IF PROVIDED
            |--------------------------------------------------------------------------
            */

            $selectedService = null;

            if (!empty($validated['service_id'])) {
                $selectedService = DB::table('services')
                    ->where('service_id', $validated['service_id'])
                    ->where('status', 'active')
                    ->where('duration_minutes', '>', 0)
                    ->first();

                if (!$selectedService) {
                    return response()->json([
                        'reply' => 'Please select an active dental service.',
                    ], 422);
                }
            }

            /*
            |--------------------------------------------------------------------------
            | GET DENTIST NAMES FROM DATABASE
            |--------------------------------------------------------------------------
            */

            $dentists = DB::table('dentists')
                ->join(
                    'users',
                    'dentists.user_id',
                    '=',
                    'users.id'
                )
                ->select(
                    'dentists.dentist_id',
                    DB::raw("
                        TRIM(CONCAT(
                            COALESCE(users.first_name, ''),
                            ' ',
                            COALESCE(users.last_name, '')
                        )) AS dentist_name
                    ")
                )
                ->orderBy('users.first_name')
                ->get();

            /*
            |--------------------------------------------------------------------------
            | BUILD DATABASE CONTEXT
            |--------------------------------------------------------------------------
            */

            $databaseContext = [
                'clinic_services' => $services,
                'dentists' => $dentists,
                'selected_service' => $selectedService,
            ];

            $databaseContextJson = json_encode(
                $databaseContext,
                JSON_UNESCAPED_UNICODE |
                JSON_UNESCAPED_SLASHES |
                JSON_PARTIAL_OUTPUT_ON_ERROR
            );

            /*
            |--------------------------------------------------------------------------
            | SYSTEM PROMPT
            |--------------------------------------------------------------------------
            */

            $systemPrompt = <<<'PROMPT'
You are DentalSmart AI, a helpful dental information and appointment assistance chatbot for DentalSmart.

Answer general dental questions in clear, beginner-friendly language.
Help users understand dental services and appointment procedures.

DATABASE RULES:
- Use the provided DentalSmart database context for clinic services, service prices, durations, and dentist names.
- Do not invent services, prices, durations, or dentist names.
- If the database context does not contain the information, clearly say that the information is not currently available.
- Prices are in Philippine pesos (₱).
- If a service is selected, answer questions about that selected service when relevant.
- Do not claim an appointment has been booked or confirmed unless the booking system confirms it.
- Available appointment dates and times must be checked through the appointment scheduling system, not guessed.

DENTAL SAFETY:
- Provide general dental information only.
- Do not diagnose dental conditions or replace a licensed dentist.
- For severe pain, swelling, fever, injury, or other urgent concerns, recommend contacting a dentist promptly.
- Be polite, professional, and concise.
PROMPT;

            $systemPrompt .= "\n\nCurrent DentalSmart database information:\n";
            $systemPrompt .= $databaseContextJson ?: '{}';

            /*
            |--------------------------------------------------------------------------
            | BUILD CHAT HISTORY
            |--------------------------------------------------------------------------
            */

            $messages = [
                [
                    'role' => 'system',
                    'content' => $systemPrompt,
                ],
            ];

            foreach ($validated['history'] ?? [] as $item) {
                $messages[] = [
                    'role' => $item['role'],
                    'content' => $item['text'],
                ];
            }

            $messages[] = [
                'role' => 'user',
                'content' => $validated['message'],
            ];

            /*
            |--------------------------------------------------------------------------
            | SEND REQUEST TO REPohive
            |--------------------------------------------------------------------------
            */

            $response = Http::withToken($apiKey)
                ->acceptJson()
                ->asJson()
                ->timeout(45)
                ->post('https://apicloud.repohive.com/api/ai/chat', [
                    'system_prompt' => $systemPrompt,
                    'message' => $validated['message'],
                    'messages' => $messages,
                    'model' => config(
                        'services.repohive.model',
                        'gpt-4o-mini'
                    ),
                    'temperature' => 0.3,
                    'max_tokens' => 1024,
                ]);

            if (!$response->successful()) {
                Log::error('Repohive AI Gateway Error', [
                    'status' => $response->status(),
                    'response' => $response->json(),
                ]);

                return response()->json([
                    'reply' => 'The AI service is currently unavailable. Please try again.',
                ], 502);
            }

            /*
            |--------------------------------------------------------------------------
            | READ AI RESPONSE
            |--------------------------------------------------------------------------
            */

            $data = $response->json();

            $reply =
                $data['message'] ??
                $data['reply'] ??
                $data['response'] ??
                data_get($data, 'choices.0.message.content');

            if (!is_string($reply) || trim($reply) === '') {
                Log::warning('Repohive AI returned an empty reply', [
                    'response' => $data,
                ]);

                return response()->json([
                    'reply' => 'The AI returned an empty response. Please try again.',
                ], 502);
            }

            return response()->json([
                'reply' => trim($reply),
            ]);

        } catch (\Throwable $e) {
            Log::error('DentalSmart Repohive AI Chat Error', [
                'error' => $e->getMessage(),
            ]);

            return response()->json([
                'reply' => 'Unable to connect to the AI service. Please try again.',
            ], 502);
        }
    }


    public function chat(Request $request)
    {
        $validated = $request->validate([
            'message' => ['required', 'string', 'max:1000'],
            'service_id' => [
                'nullable',
                'integer',
                'exists:services,service_id'
            ],
        ]);

        $message = strtolower(trim($validated['message']));

        /*
        |--------------------------------------------------------------------------
        | GET SELECTED SERVICE
        |--------------------------------------------------------------------------
        */

        $service = null;

        if (!empty($validated['service_id'])) {
            $service = DB::table('services')
                ->where('service_id', $validated['service_id'])
                ->where('status', 'active')
                ->where('duration_minutes', '>', 0)
                ->first();

            if (!$service) {
                return response()->json([
                    'reply' => 'Please select an active dental service.'
                ], 422);
            }
        }

        $duration = $service
            ? (int) $service->duration_minutes
            : self::DEFAULT_DURATION;

        $patientId = $this->getPatientId();

        if (!$patientId) {
            return response()->json([
                'reply' => 'Patient account not found.'
            ], 404);
        }

        /*
        |--------------------------------------------------------------------------
        | DETECT DATE
        |--------------------------------------------------------------------------
        */

        $date = $this->extractDate($message);

        /*
        |--------------------------------------------------------------------------
        | SHOW AVAILABLE DATES
        |--------------------------------------------------------------------------
        */

        $wantsToday = str_contains(
            $message,
            'show schedule today'
        );

        $wantsScheduleDates =
            str_contains($message, 'show schedule') ||
            str_contains($message, 'available dates') ||
            str_contains($message, 'show dates');

        $hasSpecificDate =
            preg_match('/\b\d{4}-\d{2}-\d{2}\b/', $message) ||
            preg_match('/\btomorrow\b/', $message) ||
            preg_match('/\btoday\b/', $message);

        if (!$hasSpecificDate && ($wantsToday || $wantsScheduleDates)) {

            $today = $this->today();

            $dates = $this->getAvailableDates(
                $duration,
                $wantsToday ? $today : null
            );

            if (empty($dates)) {
                return response()->json([
                    'reply' => $wantsToday
                        ? 'Sorry, there are no available morning dentist schedules today. Please check another date.'
                        : 'Sorry, there are currently no available morning dentist schedules. Please check again later.',
                    'available_dates' => [],
                    'service' => $service
                ]);
            }

            return response()->json([
                'reply' => $wantsToday
                    ? 'Here are today’s available morning schedules. Please select a date to view the available dentists and appointment times.'
                    : 'Here are the dates with available morning schedules from 9:00 AM to 12:00 PM. Please select your preferred date.',
                'available_dates' => $dates,
                'service' => $service
            ]);
        }

        /*
        |--------------------------------------------------------------------------
        | PROCESS SELECTED DATE
        |--------------------------------------------------------------------------
        */

        if (!$date) {
            return response()->json([
                'reply' => 'Please select a date from the available schedule dates, or choose Show Schedule to see available dates.',
                'service' => $service
            ]);
        }

        if ($date < $this->today()) {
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

        $schedules = $this->getSchedulesForDate($date);

        if ($schedules->isEmpty()) {
            return response()->json([
                'reply' => 'Sorry, there are no available morning dentist schedules between 9:00 AM and 12:00 PM on ' .
                    Carbon::parse($date)->format('F d, Y') .
                    '. Please choose another date.',
                'service' => $service
            ]);
        }

        /*
        |--------------------------------------------------------------------------
        | GET APPLICABLE DISCOUNT
        |--------------------------------------------------------------------------
        */

        $discount = $this->getApplicableDiscount($date);

        /*
        |--------------------------------------------------------------------------
        | GENERATE AVAILABLE SLOTS
        |--------------------------------------------------------------------------
        */

        $availableSlots = $this->generateAvailableSlots(
            $schedules,
            $date,
            $duration
        );

        /*
        |--------------------------------------------------------------------------
        | NO AVAILABLE SLOTS
        |--------------------------------------------------------------------------
        */

        if (empty($availableSlots)) {
            return response()->json([
                'reply' => 'Sorry, there are no available appointment times between 9:00 AM and 12:00 PM on this date. Please choose another date.',
                'service' => $service,
                'available_slots' => []
            ]);
        }

        /*
        |--------------------------------------------------------------------------
        | NO SERVICE SELECTED
        |--------------------------------------------------------------------------
        */

        if (!$service) {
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
                    'duration_minutes' => null,
                    'discount_id' => $discount->discount_id ?? null,
                    'discount_percentage' => $discount
                        ? (float) $discount->discount_percentage
                        : 0,
                ];
            }

            return response()->json([
                'reply' => 'Here are the available morning dentist schedules on ' .
                    Carbon::parse($date)->format('F d, Y') .
                    '. Please select a dental service to view appointment times and book a slot.',
                'available_slots' => $scheduleCards,
                'service' => null,
                'discount' => $discount ? [
                    'discount_id' => $discount->discount_id,
                    'discount_percentage' => (float) $discount->discount_percentage,
                    'start_date' => $discount->start_date,
                    'end_date' => $discount->end_date,
                ] : null
            ]);
        }

        /*
        |--------------------------------------------------------------------------
        | SERVICE SELECTED
        |--------------------------------------------------------------------------
        */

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
                    'reply' => 'Sorry, that appointment time is not available for the selected service. Please choose one of the available morning times.',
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
                ->values()
                ->map(function ($slot) use ($service, $date) {
                    return array_merge(
                        $slot,
                        $this->getDiscountPriceData($service, $date)
                    );
                })
                ->values();

            if ($dentistSlots->isEmpty()) {
                return response()->json([
                    'reply' => 'Sorry, all appointment times within this dentist’s morning schedule are already booked. Please choose another schedule.',
                    'service' => $service
                ]);
            }

            return response()->json([
                'reply' => 'Here are the available appointment times within the morning schedule of ' .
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
                $matchingSlot = array_merge(
                    $matchingSlot,
                    $this->getDiscountPriceData($service, $date)
                );

                return response()->json([
                    'reply' => 'Good news! ' .
                        $matchingSlot['dentist_name'] .
                        ' is available at ' . $time .
                        '. The selected service takes ' . $duration .
                        ' minutes. You can book this available morning slot.',
                    'available' => true,
                    'service' => $service,
                    'available_slots' => [$matchingSlot]
                ]);
            }

            return response()->json([
                'reply' => 'Sorry, that time is not available for the selected service. Please choose from the available morning appointment times.',
                'service' => $service
            ]);
        }

        /*
        |--------------------------------------------------------------------------
        | SHOW SCHEDULE CARDS WITH SELECTED SERVICE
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

            $scheduleCards[] = array_merge([
                'type' => 'schedule',
                'schedule_id' => $schedule->schedule_id,
                'dentist_id' => $schedule->dentist_id,
                'dentist_name' => $schedule->dentist_name,
                'date' => $date,
                'start_time' => Carbon::parse($schedule->start_time)->format('h:i A'),
                'end_time' => Carbon::parse($schedule->end_time)->format('h:i A'),
                'available_count' => $scheduleSlots->count(),
                'duration_minutes' => $duration,
            ], $this->getDiscountPriceData($service, $date));
        }

        return response()->json([
            'reply' => 'Here are the available morning dentist schedules on ' .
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
    | GET AVAILABLE DATES
    |--------------------------------------------------------------------------
    */

    private function getAvailableDates($duration, $onlyDate = null)
    {
        $today = $this->today();

        $query = DB::table('schedules')
            ->where('is_available', 1)
            ->whereDate('available_date', '>=', $today)
            ->whereTime('start_time', '<', self::MORNING_END)
            ->whereTime('end_time', '>', self::MORNING_START);

        if ($onlyDate) {
            $query->whereDate('available_date', $onlyDate);
        }

        $dates = $query
            ->select('available_date')
            ->distinct()
            ->orderBy('available_date')
            ->limit($onlyDate ? 1 : 30)
            ->pluck('available_date');

        $availableDates = [];

        foreach ($dates as $dateValue) {
            $date = Carbon::parse($dateValue)->format('Y-m-d');

            $schedules = $this->getSchedulesForDate($date);

            $slots = $this->generateAvailableSlots(
                $schedules,
                $date,
                $duration
            );

            if (empty($slots)) {
                continue;
            }

            $availableDates[] = [
                'date' => $date,
                'day' => Carbon::parse($date)->format('l'),
                'formatted_date' => Carbon::parse($date)->format('F d, Y'),
                'available_count' => count($slots),
            ];
        }

        return $availableDates;
    }

    /*
    |--------------------------------------------------------------------------
    | GET SCHEDULES FOR A DATE - MORNING ONLY
    |--------------------------------------------------------------------------
    */

    private function getSchedulesForDate($date)
    {
        return DB::table('schedules')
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
            ->whereDate('schedules.available_date', $date)
            ->where('schedules.is_available', 1)
            ->whereTime('schedules.start_time', '<', self::MORNING_END)
            ->whereTime('schedules.end_time', '>', self::MORNING_START)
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
    }

    /*
    |--------------------------------------------------------------------------
    | GET APPLICABLE DISCOUNT
    |--------------------------------------------------------------------------
    */

    private function getApplicableDiscount($date)
    {
        return DB::table('discounts')
            ->where('status', 'active')
            ->whereDate('start_date', '<=', $date)
            ->whereDate('end_date', '>=', $date)
            ->orderByDesc('discount_percentage')
            ->first();
    }

    /*
    |--------------------------------------------------------------------------
    | GET DISCOUNT PRICE DATA
    |--------------------------------------------------------------------------
    */

    private function getDiscountPriceData($service, $date)
    {
        if (!$service) {
            return [
                'discount_id' => null,
                'discount_percentage' => 0,
                'original_price' => null,
                'discount_amount' => null,
                'final_price' => null,
            ];
        }

        $discount = $this->getApplicableDiscount($date);

        $originalPrice = (float) $service->price;

        $percentage = $discount
            ? (float) $discount->discount_percentage
            : 0;

        $discountAmount = round(
            $originalPrice * ($percentage / 100),
            2
        );

        $finalPrice = round(
            $originalPrice - $discountAmount,
            2
        );

        return [
            'discount_id' => $discount->discount_id ?? null,
            'discount_percentage' => $percentage,
            'original_price' => round($originalPrice, 2),
            'discount_amount' => $discountAmount,
            'final_price' => $finalPrice,
        ];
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
                $date . ' ' . $appointment->appointment_time,
                self::TIMEZONE
            );

            $existingEnd = $existingStart->copy()
                ->addMinutes((int) $appointment->duration_minutes);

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
                $date . ' ' . $schedule->start_time,
                self::TIMEZONE
            );

            $end = Carbon::parse(
                $date . ' ' . $schedule->end_time,
                self::TIMEZONE
            );

            $morningStart = Carbon::parse(
                $date . ' ' . self::MORNING_START,
                self::TIMEZONE
            );

            $morningEnd = Carbon::parse(
                $date . ' ' . self::MORNING_END,
                self::TIMEZONE
            );

            if ($start->lt($morningStart)) {
                $start = $morningStart->copy();
            }

            if ($end->gt($morningEnd)) {
                $end = $morningEnd->copy();
            }

            $current = $start->copy();

            while (
                $current->copy()
                    ->addMinutes($duration)
                    ->lte($end)
            ) {
                $slotStart = $current->copy();

                if (
                    $date === $this->today() &&
                    $slotStart->lte($this->now())
                ) {
                    $current->addMinutes($duration);
                    continue;
                }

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
                    ->whereDate('available_date', $date)
                    ->where('is_available', 1)
                    ->lockForUpdate()
                    ->first();

                if (!$schedule) {
                    return null;
                }

                $service = DB::table('services')
                    ->where('service_id', $serviceId)
                    ->where('status', 'active')
                    ->where('duration_minutes', '>', 0)
                    ->first();

                if (
                    !$service ||
                    (int) $service->duration_minutes !== (int) $duration
                ) {
                    return null;
                }

                $start = Carbon::parse(
                    $date . ' ' . $schedule->start_time,
                    self::TIMEZONE
                );

                $end = Carbon::parse(
                    $date . ' ' . $schedule->end_time,
                    self::TIMEZONE
                );

                $requested = Carbon::parse(
                    $date . ' ' . $time,
                    self::TIMEZONE
                );

                $requestedEnd = $requested->copy()
                    ->addMinutes($duration);

                $morningStart = Carbon::parse(
                    $date . ' ' . self::MORNING_START,
                    self::TIMEZONE
                );

                $morningEnd = Carbon::parse(
                    $date . ' ' . self::MORNING_END,
                    self::TIMEZONE
                );

                if (
                    $requested->lt($start) ||
                    $requestedEnd->gt($end) ||
                    $requested->lt($morningStart) ||
                    $requestedEnd->gt($morningEnd) ||
                    $requested->lte($this->now())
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

                $discount = $this->getApplicableDiscount($date);

                $originalPrice = (float) $service->price;

                $discountPercentage = $discount
                    ? (float) $discount->discount_percentage
                    : 0;

                $discountAmount = round(
                    $originalPrice * ($discountPercentage / 100),
                    2
                );

                $finalPrice = round(
                    $originalPrice - $discountAmount,
                    2
                );

                return DB::table('appointments')->insertGetId([
                    'patient_id' => $patientId,
                    'service_id' => $serviceId,
                    'schedule_id' => $scheduleId,
                    'discount_id' => $discount->discount_id ?? null,
                    'original_price' => $originalPrice,
                    'discount_percentage' => $discountPercentage,
                    'discount_amount' => $discountAmount,
                    'final_price' => $finalPrice,
                    'appointment_date' => $date,
                    'appointment_time' => $requested->format('H:i:s'),
                    'status' => 'pending',
                    'created_at' => now(),
                    'updated_at' => now(),
                ], 'appointment_id');
            });

            if (!$appointmentId) {
                return response()->json([
                    'reply' => 'Sorry, that time is no longer available. Please choose another available morning slot.'
                ], 409);
            }

            /*
|--------------------------------------------------------------------------
| NOTIFY ASSIGNED DENTIST
|--------------------------------------------------------------------------
*/

$dentistUserId = DB::table('schedules as s')
    ->join(
        'dentists as d',
        's.dentist_id',
        '=',
        'd.dentist_id'
    )
    ->where('s.schedule_id', $scheduleId)
    ->value('d.user_id');

if ($dentistUserId) {
    $notification = Notification::create([
        'user_id' => $dentistUserId,
        'appointment_id' => $appointmentId,
        'message' => 'A new appointment has been booked for your schedule.',
        'is_read' => false,
    ]);

    broadcast(new NewNotification($notification))->toOthers();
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

            /*
            |--------------------------------------------------------------------------
            | GET SAVED APPOINTMENT
            |--------------------------------------------------------------------------
            */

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

            $discountMessage = (float) $appointment->discount_percentage > 0
                ? ' You received a ' .
                    $appointment->discount_percentage .
                    '% discount. Your final price is ₱' .
                    number_format((float) $appointment->final_price, 2) .
                    '.'
                : ' No active discount was applied to this appointment.';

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
                    ' minutes. Your appointment status is PENDING. Please wait for clinic confirmation.' .
                    $discountMessage,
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
    | PATIENT ID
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
    | DATE HELPERS
    |--------------------------------------------------------------------------
    */

    private function now()
    {
        return Carbon::now(self::TIMEZONE);
    }

    private function today()
    {
        return $this->now()->toDateString();
    }

    private function extractDate($message)
    {
        if (preg_match('/\b(\d{4}-\d{2}-\d{2})\b/', $message, $matches)) {
            try {
                $date = Carbon::createFromFormat(
                    '!Y-m-d',
                    $matches[1],
                    self::TIMEZONE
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
            return $this->now()->addDay()->toDateString();
        }

        if (preg_match('/\btoday\b/', $message)) {
            return $this->today();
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
                    strtoupper($matches[3]),
                    self::TIMEZONE
                )->format('h:i A');

            } catch (\Throwable $e) {
                return null;
            }
        }

        return null;
    }
}
