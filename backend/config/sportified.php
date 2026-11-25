<?php

return [
    // review (default): a Super Admin approves each application | auto: approved on submission | closed: no new applications.
    // Moves to platform_settings (editable in the UI) in Stage 4.
    'onboarding_mode' => env('SPORTIFIED_ONBOARDING_MODE', 'review'),
];
