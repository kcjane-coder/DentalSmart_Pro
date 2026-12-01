<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Appointment extends Model
{
    protected $fillable = [
    'patient_id',
    'dentist_id',
    'service_id',
    'appointment_date',
    'appointment_time',
    'status',
    'reason',
    ];

    public function service()
    {
    return $this->belongsTo(Service::class, 'service_id', 'service_id');
    }

    public function patient()
    {
        return $this->belongsTo(Patient::class);
    }

    public function dentist()
    {
        return $this->belongsTo(Dentist::class);
    }

    protected $primaryKey = 'appointment_id';
}