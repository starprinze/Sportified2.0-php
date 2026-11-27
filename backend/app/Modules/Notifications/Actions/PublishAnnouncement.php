<?php

namespace App\Modules\Notifications\Actions;

use App\Core\Audit\AuditLogger;
use App\Modules\Events\Models\Event;
use App\Modules\Notifications\Models\Announcement;
use App\Modules\Notifications\Notifications\AnnouncementPublished;
use App\Modules\Notifications\Queries\Inbox;
use Illuminate\Support\Facades\Notification;

/** Creates the announcement (the in-app inbox reads it immediately) and queues e-mail copies for people who opted in. */
final class PublishAnnouncement
{
    public function __construct(private readonly AuditLogger $audit, private readonly Inbox $inbox) {}

    public function handle(string $type, string $title, ?string $body, ?Event $event, ?string $actorId): Announcement
    {
        $a = new Announcement(['title' => $title, 'body' => $body]);
        $a->type = $type;
        $a->event_id = $event?->id;
        $a->created_by = $actorId;
        $a->save();
        $this->audit->record('announcement.published', $a, ['type' => $type, 'event_id' => $event?->id]);

        $audience = $this->inbox->emailAudience($a);
        if ($audience->isNotEmpty()) {
            Notification::send($audience, AnnouncementPublished::from($a));
        }

        return $a;
    }
}
