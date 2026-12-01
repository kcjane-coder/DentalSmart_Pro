<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Mail;

class EmailTestController extends Controller
{
    public function send(Request $request)
    {
        $request->validate([
            'email' => 'required|email',
        ]);

        Mail::raw(
            'This is a test email from DentalSmart using Resend.',
            function ($message) use ($request) {
                $message->to($request->email)
                    ->subject('DentalSmart Email Test');
            }
        );

        return response()->json([
            'success' => true,
            'message' => 'Email sent successfully!'
        ]);
    }
}