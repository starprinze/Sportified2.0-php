<?php

namespace App\Core\Http;

use RuntimeException;

/** A deliberate, user-presentable failure with a stable machine code, rendered in the standard error shape. */
final class ApiProblem extends RuntimeException
{
    public function __construct(public readonly int $status, public readonly string $errorCode, string $message)
    {
        parent::__construct($message);
    }
}
