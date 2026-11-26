<?php

namespace App\Modules\Matches\Events;

use App\Modules\Matches\Models\GameMatch;

/** Dispatched after a match is finished or its result corrected (inside no open transaction: listeners may queue work). */
final class ResultRecorded
{
    public function __construct(public readonly GameMatch $match, public readonly bool $correction, public readonly ?int $previousVersion = null) {}
}
