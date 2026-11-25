<?php

namespace App\Modules\Organisations\Actions;

use App\Modules\Organisations\Models\Organisation;
use Illuminate\Support\Str;

final class OrganisationSlug
{
    /** Names that would collide with app routes or look official. */
    private const RESERVED = ['admin', 'api', 'app', 'www', 'login', 'logout', 'register', 'events', 'about', 'super-admin',
        'sportified', 'support', 'help', 'static', 'assets', 'status', 'organisations', 'organizations'];

    public static function make(string $name): string
    {
        $base = Str::limit(Str::slug($name), 60, '') ?: 'organisation';
        if (in_array($base, self::RESERVED, true)) {
            $base .= '-org';
        }

        $slug = $base;
        for ($i = 2; Organisation::withTrashed()->where('slug', $slug)->exists(); $i++) {
            $slug = $base.'-'.$i;
        }

        return $slug;
    }
}
