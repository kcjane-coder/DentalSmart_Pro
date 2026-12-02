<?php

namespace App\Events;

use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class NewNotification implements ShouldBroadcastNow
{
    use Dispatchable, SerializesModels;

    public $notification;
    public $userId;

    public function __construct($notification)
    {
        $this->notification = $notification;
        $this->userId = $notification->user_id;
    }

    public function broadcastOn(): array
    {
        return [
            new PrivateChannel('notifications.' . $this->userId),
        ];
    }

    public function broadcastAs(): string
    {
        return 'new.notification';
    }

    public function broadcastWith(): array
    {
        return [
            'notification' => [
                'notification_id' => $this->notification->notification_id,
                'user_id' => $this->notification->user_id,
                'appointment_id' => $this->notification->appointment_id,
                'message' => $this->notification->message,
                'is_read' => (bool) $this->notification->is_read,
                'created_at' => $this->notification->created_at,
            ],
        ];
    }
}
