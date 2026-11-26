<?php

namespace App\Modules\Predictions\Listeners;

use App\Modules\Matches\Events\ResultRecorded;
use App\Modules\Predictions\Actions\SettlePredictions;

final class SettleOnResult
{
    public function __construct(private readonly SettlePredictions $settle) {}

    public function handle(ResultRecorded $e): void
    {
        $this->settle->handle($e->match->id);
    }
}
