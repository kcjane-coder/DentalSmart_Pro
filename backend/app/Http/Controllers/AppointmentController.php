<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Carbon\Carbon;
use App\Models\Notification;
use App\Events\NewNotification;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;

class AppointmentController extends Controller
{
    private const DEFAULT_DURATION = 15;

    /*
    |--------------------------------------------------------------------------
    | APPOINTMENT QUERY
    |--------------------------------------------------------------------------
    */

    private function appointmentQuery()
    {
        return DB::table('appointments')
            ->join(
                'schedules',
                'appointments.schedule_id',
                '=',
                'schedules.schedule_id'
            )
            ->leftJoin(
                'dentists',
                'schedules.dentist_id',
                '=',
                'dentists.dentist_id'
            )
            ->leftJoin(
                'users as dentist_users',
                'dentists.user_id',
                '=',
                'dentist_users.id'
            )
            ->leftJoin(
                'patients',
                'appointments.patient_id',
                '=',
                'patients.patient_id'
            )
            ->leftJoin(
                'users as patient_users',
                'patients.user_id',
                '=',
                'patient_users.id'
            )
            ->leftJoin(
                'services',
                'appointments.service_id',
                '=',
                'services.service_id'
            )
            ->select(
                'appointments.*',
                'schedules.dentist_id',
                'dentist_users.first_name as dentist_first_name',
                'dentist_users.last_name as dentist_last_name',
                'patient_users.first_name as patient_first_name',
                'patient_users.last_name as patient_last_name',
                'patient_users.email as patient_email',
                'services.service_name',
                'services.duration_minutes',
                'services.price'
            );
    }

    /*
    |--------------------------------------------------------------------------
    | GET SERVICE DURATION
    |--------------------------------------------------------------------------
    */

    private function getServiceDuration($serviceId)
    {
        $service = DB::table('services')
            ->where('service_id', $serviceId)
            ->where('status', 'active')
            ->first();

        if (!$service) {
            abort(422, 'The selected service is unavailable.');
        }

        $duration = (int) $service->duration_minutes;

        if ($duration <= 0) {
            abort(422, 'The selected service has an invalid duration.');
        }

        return $duration;
    }

    /*
    |--------------------------------------------------------------------------
    | CHECK APPOINTMENT TIME CONFLICT
    |--------------------------------------------------------------------------
    */

    private function hasAppointmentConflict(
        $scheduleId,
        $date,
        Carbon $requestedStart,
        $requestedEnd,
        $excludeAppointmentId = null
    ) {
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
            ->when(
                $excludeAppointmentId,
                function ($query) use ($excludeAppointmentId) {
                    $query->where(
                        'appointments.appointment_id',
                        '!=',
                        $excludeAppointmentId
                    );
                }
            )
            ->select(
                'appointments.appointment_time',
                'services.duration_minutes'
            )
            ->get();

        foreach ($appointments as $existing) {
            $existingStart = Carbon::parse(
                $date . ' ' . $existing->appointment_time
            );

            $existingDuration = (int) (
                $existing->duration_minutes ?: self::DEFAULT_DURATION
            );

            $existingEnd = $existingStart->copy()
                ->addMinutes($existingDuration);

            if (
                $requestedStart->lt($existingEnd) &&
                $requestedEnd->gt($existingStart)
            ) {
                return true;
            }
        }

        return false;
    }

    /*
    |--------------------------------------------------------------------------
    | VALIDATE APPOINTMENT SLOT
    |--------------------------------------------------------------------------
    */

    private function validateAppointmentSlot(
        $schedule,
        $date,
        $time,
        $duration,
        $excludeAppointmentId = null
    ) {
        $start = Carbon::parse(
            $schedule->available_date . ' ' . $schedule->start_time
        );

        $end = Carbon::parse(
            $schedule->available_date . ' ' . $schedule->end_time
        );

        $requestedStart = Carbon::createFromFormat(
            'Y-m-d H:i',
            $date . ' ' . $time
        );

        $requestedEnd = $requestedStart->copy()
            ->addMinutes($duration);

        if (
            $requestedStart->lt($start) ||
            $requestedEnd->gt($end)
        ) {
            abort(
                422,
                'The selected service duration does not fit within the dentist schedule.'
            );
        }

        if (
            $start->diffInMinutes($requestedStart) % $duration !== 0
        ) {
            abort(
                422,
                'Invalid appointment time. Please select a valid available slot based on the service duration.'
            );
        }

        if ($this->hasAppointmentConflict(
            $schedule->schedule_id,
            $date,
            $requestedStart,
            $requestedEnd,
            $excludeAppointmentId
        )) {
            abort(
                409,
                'This appointment time overlaps with another booked appointment.'
            );
        }

        return $requestedStart;
    }

    /*
    |--------------------------------------------------------------------------
    | GET APPOINTMENTS
    |--------------------------------------------------------------------------
    */

    public function index()
    {
        $query = $this->appointmentQuery();

        if (auth()->user()->role === 'patient') {
            $patientId = $this->getPatientId();

            if (!$patientId) {
                return response()->json([
                    'message' => 'Patient not found.'
                ], 404);
            }

            $query->where(
                'appointments.patient_id',
                $patientId
            );
        }

        if (auth()->user()->role === 'dentist') {
            $dentistId = DB::table('dentists')
                ->where('user_id', auth()->id())
                ->value('dentist_id');

            if (!$dentistId) {
                return response()->json([
                    'message' => 'Dentist account not found.'
                ], 404);
            }

            $query->where(
                'schedules.dentist_id',
                $dentistId
            );
        }

        $appointments = $query
            ->orderByDesc('appointments.appointment_date')
            ->orderByDesc('appointments.appointment_time')
            ->get();

        return response()->json([
            'message' => 'Appointments retrieved successfully.',
            'appointments' => $appointments
        ]);
    }

    /*
    |--------------------------------------------------------------------------
    | CREATE APPOINTMENT
    |--------------------------------------------------------------------------
    */

    public function store(Request $request)
    {
        $role = auth()->user()->role;

        $validated = $request->validate([
            'schedule_id' => [
                'required',
                'integer',
                'exists:schedules,schedule_id'
            ],
            'service_id' => [
                'required',
                'integer',
                'exists:services,service_id'
            ],
            'appointment_date' => [
                'required',
                'date'
            ],
            'appointment_time' => [
                'required',
                'date_format:H:i'
            ],
            'patient_id' => $role === 'staff' || $role === 'admin'
                ? [
                    'required',
                    'integer',
                    'exists:patients,patient_id'
                ]
                : [
                    'nullable',
                    'integer'
                ],
        ]);

        $patientId = $role === 'patient'
            ? $this->getPatientId()
            : ($validated['patient_id'] ?? null);

        if (!$patientId) {
            return response()->json([
                'message' => 'Patient not found.'
            ], 404);
        }

        try {
            $appointmentId = DB::transaction(function () use (
                $validated,
                $patientId
            ) {
                $schedule = DB::table('schedules')
                    ->where(
                        'schedule_id',
                        $validated['schedule_id']
                    )
                    ->lockForUpdate()
                    ->first();

                if (
                    !$schedule ||
                    (int) $schedule->is_available !== 1 ||
                    $schedule->available_date !== $validated['appointment_date']
                ) {
                    abort(
                        422,
                        'The selected dentist schedule is unavailable.'
                    );
                }

                $serviceDuration = $this->getServiceDuration(
                    $validated['service_id']
                );

                $requested = $this->validateAppointmentSlot(
                    $schedule,
                    $validated['appointment_date'],
                    $validated['appointment_time'],
                    $serviceDuration
                );

                return DB::table('appointments')->insertGetId([
                    'patient_id' => $patientId,
                    'schedule_id' => $schedule->schedule_id,
                    'service_id' => $validated['service_id'],
                    'appointment_date' => $validated['appointment_date'],
                    'appointment_time' => $requested->format('H:i:s'),
                    'status' => 'pending',
                    'created_at' => now(),
                    'updated_at' => now(),
                ], 'appointment_id');
            });

            $appointmentDetails = $this->appointmentQuery()
                ->where('appointments.appointment_id', $appointmentId)
                ->first();

            // Notify assigned dentist.

       // Notify the dentist assigned to this appointment.

\Log::info('DENTIST NOTIFICATION: checking appointment', [
    'appointment_id' => $appointmentId,
]);

$dentistUserId = DB::table('appointments as a')
    ->join('schedules as s', 'a.schedule_id', '=', 's.schedule_id')
    ->join('dentists as d', 's.dentist_id', '=', 'd.dentist_id')
    ->where('a.appointment_id', $appointmentId)
    ->value('d.user_id');

\Log::info('DENTIST NOTIFICATION: target found', [
    'appointment_id' => $appointmentId,
    'dentist_user_id' => $dentistUserId,
]);

if ($dentistUserId) {
    $patientName = trim(
        ($appointmentDetails->patient_first_name ?? '') . ' ' .
        ($appointmentDetails->patient_last_name ?? '')
    );

    $serviceName = $appointmentDetails->service_name
        ?? 'Dental Service';

    $notification = $this->createNotification(
        $dentistUserId,
        $appointmentId,
        "New appointment booked by {$patientName} for {$serviceName}."
    );

    \Log::info('DENTIST NOTIFICATION: created successfully', [
        'notification_id' => $notification->notification_id,
        'user_id' => $notification->user_id,
        'appointment_id' => $notification->appointment_id,
    ]);
}

            // Notify all staff.

            $staffUsers = DB::table('users')
                ->where('role', 'staff')
                ->get();

            foreach ($staffUsers as $staff) {
                $this->createNotification(
                    $staff->id,
                    $appointmentId,
                    'A new appointment has been booked.'
                );
            }

            return response()->json([
                'message' => 'Appointment successfully booked.',
                'appointment' => $appointmentDetails
            ], 201);

        } catch (\Throwable $e) {
            report($e);

            $statusCode = $e instanceof HttpExceptionInterface
                ? $e->getStatusCode()
                : 500;

            return response()->json([
                'message' => $e->getMessage()
            ], $statusCode);
        }
    }

    /*
    |--------------------------------------------------------------------------
    | SHOW SINGLE APPOINTMENT
    |--------------------------------------------------------------------------
    */

    public function show($id)
    {
        $appointment = $this->appointmentQuery()
            ->where('appointments.appointment_id', $id)
            ->first();

        if (!$appointment) {
            return response()->json([
                'message' => 'Appointment not found.'
            ], 404);
        }

        $user = auth()->user();

        if ($user->role === 'patient') {
            $patientId = $this->getPatientId();

            if ((int) $appointment->patient_id !== (int) $patientId) {
                return response()->json([
                    'message' => 'Unauthorized.'
                ], 403);
            }
        }

        if ($user->role === 'dentist') {
            $dentistId = DB::table('dentists')
                ->where('user_id', $user->id)
                ->value('dentist_id');

            if ((int) $appointment->dentist_id !== (int) $dentistId) {
                return response()->json([
                    'message' => 'Unauthorized.'
                ], 403);
            }
        }

        return response()->json([
            'appointment' => $appointment
        ]);
    }

    /*
    |--------------------------------------------------------------------------
    | UPDATE APPOINTMENT
    |--------------------------------------------------------------------------
    */

    public function update(Request $request, $id)
    {
        $appointment = DB::table('appointments')
            ->where('appointment_id', $id)
            ->first();

        if (!$appointment) {
            return response()->json([
                'message' => 'Appointment not found.'
            ], 404);
        }

        $user = auth()->user();
        $role = $user->role;

        $validated = $request->validate([
            'patient_id' => [
                'sometimes',
                'required',
                'integer',
                'exists:patients,patient_id'
            ],
            'schedule_id' => [
                'sometimes',
                'required',
                'integer',
                'exists:schedules,schedule_id'
            ],
            'service_id' => [
                'sometimes',
                'required',
                'integer',
                'exists:services,service_id'
            ],
            'appointment_date' => [
                'sometimes',
                'required',
                'date'
            ],
            'appointment_time' => [
                'sometimes',
                'required',
                'date_format:H:i'
            ],
            'status' => [
                'sometimes',
                'required',
                'in:pending,approved,cancelled,in_progress,completed'
            ],
        ]);

        if (empty($validated)) {
            return response()->json([
                'message' => 'No appointment changes were provided.'
            ], 422);
        }

        // Role permissions.

        if ($role === 'patient') {
            if (
                count($validated) !== 1 ||
                !isset($validated['status']) ||
                $validated['status'] !== 'cancelled'
            ) {
                return response()->json([
                    'message' => 'Patients are only allowed to cancel their own appointments.'
                ], 403);
            }

            $patientId = $this->getPatientId();

            if ((int) $appointment->patient_id !== (int) $patientId) {
                return response()->json([
                    'message' => 'You can only cancel your own appointment.'
                ], 403);
            }

            if (!$this->canPatientCancel($appointment)) {
                return response()->json([
                    'message' => 'Appointments can only be cancelled at least 24 hours before the scheduled time. Please contact the clinic for assistance.'
                ], 422);
            }

        } elseif ($role === 'staff') {
            if (
                count($validated) !== 1 ||
                !isset($validated['status']) ||
                !in_array($validated['status'], ['approved', 'cancelled'])
            ) {
                return response()->json([
                    'message' => 'Staff can only approve or cancel appointments.'
                ], 403);
            }

        } elseif ($role === 'dentist') {
            if (
                count($validated) !== 1 ||
                !isset($validated['status']) ||
                !in_array($validated['status'], ['in_progress', 'completed'])
            ) {
                return response()->json([
                    'message' => 'Dentists can only update appointments to in progress or completed.'
                ], 403);
            }

            $dentistId = DB::table('dentists')
                ->where('user_id', $user->id)
                ->value('dentist_id');

            $appointmentDentistId = DB::table('schedules')
                ->where('schedule_id', $appointment->schedule_id)
                ->value('dentist_id');

            if ((int) $appointmentDentistId !== (int) $dentistId) {
                return response()->json([
                    'message' => 'You can only update your own appointments.'
                ], 403);
            }

        } elseif ($role !== 'admin') {
            return response()->json([
                'message' => 'Unauthorized.'
            ], 403);
        }

        if (
            isset($validated['status']) &&
            $appointment->status === 'cancelled'
        ) {
            return response()->json([
                'message' => 'This appointment is already cancelled.'
            ], 422);
        }

        if (
            isset($validated['status']) &&
            in_array($appointment->status, ['completed', 'in_progress']) &&
            in_array($validated['status'], ['approved', 'cancelled'])
        ) {
            return response()->json([
                'message' => 'This appointment can no longer be approved or cancelled.'
            ], 422);
        }

        $scheduleId = $validated['schedule_id'] ?? $appointment->schedule_id;
        $date = $validated['appointment_date'] ?? $appointment->appointment_date;
        $time = $validated['appointment_time'] ?? substr($appointment->appointment_time, 0, 5);
        $serviceId = $validated['service_id'] ?? $appointment->service_id;

        $scheduleChanged =
            (int) $scheduleId !== (int) $appointment->schedule_id ||
            $date !== $appointment->appointment_date ||
            $time !== substr($appointment->appointment_time, 0, 5);

        $serviceChanged =
            (int) $serviceId !== (int) $appointment->service_id;

        $needsSlotValidation = $scheduleChanged || $serviceChanged;

        if (
            $scheduleChanged &&
            ($validated['status'] ?? $appointment->status) === 'cancelled'
        ) {
            return response()->json([
                'message' => 'Cannot reschedule an appointment while cancelling it.'
            ], 422);
        }

        try {
            DB::transaction(function () use (
                $validated,
                $scheduleId,
                $date,
                $time,
                $serviceId,
                $needsSlotValidation,
                $id
            ) {
                if ($needsSlotValidation) {
                    $schedule = DB::table('schedules')
                        ->where('schedule_id', $scheduleId)
                        ->lockForUpdate()
                        ->first();

                    if (
                        !$schedule ||
                        (int) $schedule->is_available !== 1 ||
                        $date !== $schedule->available_date
                    ) {
                        abort(
                            422,
                            'The selected dentist schedule is not available for that date.'
                        );
                    }

                    $serviceDuration = $this->getServiceDuration($serviceId);

                    $this->validateAppointmentSlot(
                        $schedule,
                        $date,
                        $time,
                        $serviceDuration,
                        $id
                    );
                }

                $updates = [];

                if (isset($validated['patient_id'])) {
                    $updates['patient_id'] = $validated['patient_id'];
                }

                if (isset($validated['service_id'])) {
                    $updates['service_id'] = $serviceId;
                }

                if (
                    isset($validated['schedule_id']) ||
                    isset($validated['appointment_date']) ||
                    isset($validated['appointment_time'])
                ) {
                    $updates['schedule_id'] = $scheduleId;
                    $updates['appointment_date'] = $date;
                    $updates['appointment_time'] = Carbon::createFromFormat(
                        'Y-m-d H:i',
                        $date . ' ' . $time
                    )->format('H:i:s');
                }

                if (isset($validated['status'])) {
                    $updates['status'] = $validated['status'];

                    $updates['cancelled_at'] =
                        $validated['status'] === 'cancelled'
                            ? now()
                            : null;
                }

                $updates['updated_at'] = now();

                DB::table('appointments')
                    ->where('appointment_id', $id)
                    ->update($updates);
            });

            // Notify patient when appointment status changes.

            if (isset($validated['status'])) {
                $updatedAppointment = DB::table('appointments')
                    ->where('appointment_id', $id)
                    ->first();

                $patientUserId = DB::table('patients')
                    ->where(
                        'patient_id',
                        $updatedAppointment->patient_id
                    )
                    ->value('user_id');

                $message = match ($validated['status']) {
                    'approved' => 'Your appointment has been approved.',
                    'cancelled' => 'Your appointment has been cancelled.',
                    'in_progress' => 'Your appointment is now in progress.',
                    'completed' => 'Your appointment has been completed.',
                    default => 'Your appointment status has been updated.',
                };

                if ($patientUserId) {
                    $this->createNotification(
                        $patientUserId,
                        $id,
                        $message
                    );
                }
            }

            $updatedAppointment = $this->appointmentQuery()
                ->where('appointments.appointment_id', $id)
                ->first();

            return response()->json([
                'message' => 'Appointment updated successfully.',
                'appointment' => $updatedAppointment
            ]);

        } catch (\Throwable $e) {
            report($e);

            $statusCode = $e instanceof HttpExceptionInterface
                ? $e->getStatusCode()
                : 500;

            return response()->json([
                'message' => $e->getMessage()
            ], $statusCode);
        }
    }

    /*
    |--------------------------------------------------------------------------
    | CANCEL APPOINTMENT
    |--------------------------------------------------------------------------
    */

    public function destroy($id)
    {
        $appointment = DB::table('appointments')
            ->where('appointment_id', $id)
            ->first();

        if (!$appointment) {
            return response()->json([
                'message' => 'Appointment not found.'
            ], 404);
        }

        $user = auth()->user();

        if (!in_array($user->role, ['patient', 'staff'])) {
            return response()->json([
                'message' => 'You are not authorized to cancel appointments.'
            ], 403);
        }

        if ($user->role === 'patient') {
            $patientId = $this->getPatientId();

            if ((int) $appointment->patient_id !== (int) $patientId) {
                return response()->json([
                    'message' => 'You can only cancel your own appointment.'
                ], 403);
            }

            if (!$this->canPatientCancel($appointment)) {
                return response()->json([
                    'message' => 'Appointments can only be cancelled at least 24 hours before the scheduled time. Please contact the clinic for assistance.'
                ], 422);
            }
        }

        if ($appointment->status === 'cancelled') {
            return response()->json([
                'message' => 'Appointment is already cancelled.'
            ], 422);
        }

        if (in_array($appointment->status, ['completed', 'in_progress'])) {
            return response()->json([
                'message' => 'This appointment can no longer be cancelled.'
            ], 422);
        }

        DB::table('appointments')
            ->where('appointment_id', $id)
            ->update([
                'status' => 'cancelled',
                'cancelled_at' => now(),
                'updated_at' => now()
            ]);

        $patientUserId = DB::table('patients')
            ->where('patient_id', $appointment->patient_id)
            ->value('user_id');

        if ($patientUserId) {
            $this->createNotification(
                $patientUserId,
                $id,
                'Your appointment has been cancelled.'
            );
        }

        return response()->json([
            'message' => 'Appointment cancelled successfully.'
        ]);
    }

    /*
    |--------------------------------------------------------------------------
    | CHECK PATIENT 24-HOUR CANCELLATION RULE
    |--------------------------------------------------------------------------
    */

    private function canPatientCancel($appointment)
    {
        $appointmentDateTime = Carbon::parse(
            $appointment->appointment_date . ' ' .
            $appointment->appointment_time
        );

        return $appointmentDateTime->greaterThanOrEqualTo(
            now()->addHours(24)
        );
    }

    /*
    |--------------------------------------------------------------------------
    | GET LOGGED-IN PATIENT ID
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
    | CREATE NOTIFICATION
    |--------------------------------------------------------------------------
    */

    private function createNotification(
        $userId,
        $appointmentId,
        $message
    ) {
        $notification = Notification::create([
            'user_id' => $userId,
            'appointment_id' => $appointmentId,
            'message' => $message,
            'is_read' => false,
        ]);

        broadcast(new NewNotification($notification))->toOthers();

        return $notification;
    }

    /*
    |--------------------------------------------------------------------------
    | DENTIST DASHBOARD
    |--------------------------------------------------------------------------
    */

    public function dentistDashboard()
    {
        $dentistId = DB::table('dentists')
            ->where('user_id', auth()->id())
            ->value('dentist_id');

        if (!$dentistId) {
            return response()->json([
                'message' => 'Dentist account not found.'
            ], 404);
        }

        $today = Carbon::today();
        $todayDate = $today->toDateString();

        $weekStart = Carbon::now()->startOfWeek(Carbon::MONDAY);
        $weekEnd = Carbon::now()->endOfWeek(Carbon::SUNDAY);

        $baseQuery = DB::table('appointments')
            ->join(
                'schedules',
                'appointments.schedule_id',
                '=',
                'schedules.schedule_id'
            )
            ->where('schedules.dentist_id', $dentistId);

        // Today's statistics.

        $totalToday = (clone $baseQuery)
            ->where('appointments.appointment_date', $todayDate)
            ->where('appointments.status', '!=', 'cancelled')
            ->count();

        $confirmed = (clone $baseQuery)
            ->where('appointments.appointment_date', $todayDate)
            ->where('appointments.status', 'approved')
            ->count();

        $pending = (clone $baseQuery)
            ->where('appointments.appointment_date', $todayDate)
            ->where('appointments.status', 'pending')
            ->count();

        $weeklySlots = DB::table('schedules')
            ->where('dentist_id', $dentistId)
            ->where('is_available', true)
            ->whereBetween('available_date', [
                $weekStart->toDateString(),
                $weekEnd->toDateString()
            ])
            ->count();

        /*
         * IMPORTANT:
         * No date filter and no cancelled-status filter here.
         * This returns ALL appointments for the dentist.
         */

        $appointments = DB::table('appointments')
            ->join(
                'schedules',
                'appointments.schedule_id',
                '=',
                'schedules.schedule_id'
            )
            ->leftJoin(
                'patients',
                'appointments.patient_id',
                '=',
                'patients.patient_id'
            )
            ->leftJoin(
                'users as patient_users',
                'patients.user_id',
                '=',
                'patient_users.id'
            )
            ->leftJoin(
                'services',
                'appointments.service_id',
                '=',
                'services.service_id'
            )
            ->where('schedules.dentist_id', $dentistId)
            ->select(
                'appointments.appointment_id',
                'appointments.appointment_date',
                'appointments.appointment_time',
                'appointments.status',
                'appointments.patient_id',
                'appointments.service_id',
                'services.service_name',
                'services.duration_minutes',
                'patient_users.first_name as patient_first_name',
                'patient_users.last_name as patient_last_name'
            )
            ->orderByDesc('appointments.appointment_date')
            ->orderBy('appointments.appointment_time')
            ->get();

        return response()->json([
            'message' => 'Dentist dashboard retrieved successfully.',
            'statistics' => [
                'total_today' => $totalToday,
                'confirmed' => $confirmed,
                'pending' => $pending,
                'weekly_slots' => $weeklySlots,
            ],
            'appointments' => $appointments,
            'date' => $todayDate,
        ]);
    }

    /*
    |--------------------------------------------------------------------------
    | DENTIST PATIENTS
    |--------------------------------------------------------------------------
    */

    public function dentistPatients()
    {
        $dentistId = DB::table('dentists')
            ->where('user_id', auth()->id())
            ->value('dentist_id');

        if (!$dentistId) {
            return response()->json([
                'message' => 'Dentist account not found.'
            ], 404);
        }

        $patients = DB::table('patients')
            ->join(
                'appointments',
                'patients.patient_id',
                '=',
                'appointments.patient_id'
            )
            ->join(
                'schedules',
                'appointments.schedule_id',
                '=',
                'schedules.schedule_id'
            )
            ->join(
                'users',
                'patients.user_id',
                '=',
                'users.id'
            )
            ->where('schedules.dentist_id', $dentistId)
            ->select(
                'patients.patient_id',
                'users.first_name',
                'users.last_name',
                'users.email',
                'users.phone_number',
                'users.gender',
                'users.date_of_birth',
                DB::raw(
                    'MAX(appointments.appointment_date) as last_appointment'
                )
            )
            ->groupBy(
                'patients.patient_id',
                'users.first_name',
                'users.last_name',
                'users.email',
                'users.phone_number',
                'users.gender',
                'users.date_of_birth'
            )
            ->orderBy('users.first_name')
            ->get();

        return response()->json([
            'message' => 'Dentist patients retrieved successfully.',
            'patients' => $patients
        ]);
    }
}
