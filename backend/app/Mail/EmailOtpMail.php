<?php

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Queue\SerializesModels;

class EmailOtpMail extends Mailable
{
    use Queueable, SerializesModels;

    public string $otp;

    public function __construct(string $otp)
    {
        $this->otp = $otp;
    }

    public function build()
    {
        return $this->subject('DentalSmart Email Verification Code')
            ->html("
                <div style='font-family:Arial,sans-serif;max-width:500px;margin:auto;padding:25px;'>
                    <h2 style='color:#167d91;'>DentalSmart</h2>
                    <p>Hello!</p>
                    <p>Use this verification code to verify your email address:</p>
                    <div style='font-size:32px;font-weight:bold;letter-spacing:8px;color:#167d91;padding:20px 0;'>
                        {$this->otp}
                    </div>
                    <p>This code expires in 5 minutes.</p>
                    <p>If you did not create a DentalSmart account, you can ignore this email.</p>
                </div>
            ");
    }
}