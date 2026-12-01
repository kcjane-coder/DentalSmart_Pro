<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class RegistrationOtp extends Model
{
    protected $fillable = [
        'email',
        'first_name',
        'last_name',
        'phone_number',
        'gender',
        'date_of_birth',
        'password_hash',
        'otp_hash',
        'attempts',
        'expires_at',
        'last_sent_at',
    ];

    protected function casts(): array
    {
        return [
            'date_of_birth' => 'date',
            'expires_at' => 'datetime',
            'last_sent_at' => 'datetime',
        ];
    }
}