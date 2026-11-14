<?php

namespace App\Core\Tenancy\Exceptions;

use LogicException;

/** Code tried to create or move a row into an organisation other than the established tenant. */
final class CrossTenantWrite extends LogicException {}
