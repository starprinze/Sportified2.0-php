<?php

namespace App\Modules\Notifications\Notifications;

use App\Modules\Notifications\Models\Announcement;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/** E-mail copy of an announcement, queued (database queue). Only sent to people who opted in to e-mail. No paid service is needed: the mailer is configurable (log by default). */
final class AnnouncementPublished extends Notification implements ShouldQueue
{
    use Queueable;

    public function __construct(private readonly string $title, private readonly ?string $body, private readonly string $type) {}

    public static function from(Announcement $a): self
    {
        return new self($a->title, $a->body, $a->type);
    }

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $mail = (new MailMessage)->subject($this->title);
        if ($this->body) {
            $mail->line($this->body);
        }

        return $mail->line('You receive this because you follow this event or belong to its organisation. Change this any time under notification preferences.');
    }
}
