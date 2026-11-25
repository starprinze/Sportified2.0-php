<?php

namespace App\Core\Http;

use RuntimeException;

/** A deliberate, user-presentable failure with a stable machine code, rendered in the standard error shape. */
final class ApiProblem extends RuntimeException
{
    /** @param array<string, mixed> $meta extra machine-readable context returned under `meta` (e.g. duplicate candidates) */
    public function __construct(public readonly int $status, public readonly string $errorCode, string $message, public readonly array $meta = [])
    {
        parent::__construct($message);
    }
}
