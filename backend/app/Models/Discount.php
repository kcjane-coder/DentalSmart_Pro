<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Discount extends Model
{
    protected $primaryKey = 'discount_id';

    protected $fillable = [
        'post_id',
        'discount_percentage',
        'start_date',
        'end_date',
        'status',
    ];

    protected $casts = [
        'discount_percentage' => 'decimal:2',
        'start_date' => 'date',
        'end_date' => 'date',
    ];

    public function post()
    {
        return $this->belongsTo(
            Post::class,
            'post_id',
            'post_id'
        );
    }

    public function appointments()
    {
        return $this->hasMany(
            Appointment::class,
            'discount_id',
            'discount_id'
        );
    }
}
