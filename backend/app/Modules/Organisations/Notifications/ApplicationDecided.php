<?php

namespace App\Modules\Organisations\Notifications;

use App\Modules\Organisations\Models\OrganisationApplication;
use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

final class ApplicationDecided extends Notification
{
    use Queueable;

    public function __construct(private readonly OrganisationApplication $application) {}

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $a = $this->application;
        $mail = (new MailMessage)->subject("Your Sportified application: {$a->status}");

        $mail->line(match ($a->status) {
            'approved' => "Good news: \"{$a->name}\" has been approved. You are now the owner and can sign in to manage it.",
            'rejected' => "Your application for \"{$a->name}\" was not approved.",
            default => "We need a little more information about \"{$a->name}\" before we can decide.",
        });
        if ($a->decision_note) {
            $mail->line('Note from the reviewer: '.$a->decision_note);
        }

        return $mail->action('Open Sportified', rtrim((string) config('app.frontend_url'), '/'));
    }
}
