<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Schedule extends Model
{
    protected $primaryKey = 'schedule_id';

    protected $fillable = [
        'dentist_id',
        'available_date',
        'start_time',
        'end_time',
        'is_available',
    ];

    protected $casts = [
        'available_date' => 'date',
        'is_available' => 'boolean',
    ];

    public function dentist()
    {
        return $this->belongsTo(
            Dentist::class,
            'dentist_id',
            'dentist_id'
        );
    }

    public function discounts()
    {
        return $this->belongsToMany(
            Discount::class,
            'discount_schedules',
            'schedule_id',
            'discount_id',
            'schedule_id',
            'discount_id'
        )->withTimestamps();
    }
}
