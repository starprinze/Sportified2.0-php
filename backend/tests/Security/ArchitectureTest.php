<?php

use App\Core\Database\Model;
use Symfony\Component\Finder\Finder;

/**
 * Static guardrails that keep tenant isolation from being undone by a later change. Each rule is a pure function over
 * source text, so the tests below also prove each rule really catches what it claims to.
 */

/** Files allowed to do the otherwise-forbidden thing (path relative to app/). Keep these lists tiny and justified. */
const ALLOW_WITHOUT_TENANCY = [
    'Core/Tenancy/TenantContext.php',            // the definition itself
    'Modules/Events/Queries/EventDirectory.php', // public directory, platform listing, ability lookup (output via PublicEventResource)
    'Modules/Media/Queries/PublicMedia.php',      // gallery items and ENABLED streams of visible events
    'Modules/Insights/Queries/Insights.php',     // platform overview (admin-only route) and the caller's own profile history
    'Modules/Engagement/Queries/PublicEngagement.php', // commentary and reactions of visible matches
    'Modules/Notifications/Queries/Inbox.php',   // the user's own inbox across organisations (only what they may see)
    'Modules/Matches/Queries/PublicMatches.php', // public matches of visible events (output via PublicMatchResource)
    'Modules/Teams/Queries/PublicTeams.php',     // public teams/rosters of one visible event (output via PublicEntryResource)
];
const ALLOW_FORCE_FILL = ['Core/Audit/AuditLogger.php', 'Console/Commands/MakePlatformAdmin.php'];                      // the audit row is built by trusted code
const ALLOW_RAW_DB = [];                                                      // none: raw SQL belongs in migrations

/** Source with comments removed and, optionally, string literals blanked, so words in messages/docs never trigger a rule. */
function sourceWithout(string $code, bool $strings): string
{
    $out = '';
    foreach (token_get_all(str_starts_with(ltrim($code), '<?php') ? $code : '<?php '.$code) as $token) {
        if (! is_array($token)) {
            $out .= $token;

            continue;
        }
        $out .= match (true) {
            in_array($token[0], [T_COMMENT, T_DOC_COMMENT], true) => ' ',
            $strings && in_array($token[0], [T_CONSTANT_ENCAPSED_STRING, T_ENCAPSED_AND_WHITESPACE], true) => '""',
            default => $token[1],
        };
    }

    return $out;
}

/** @return list<string> */
function architectureViolations(string $rawCode, string $path): array
{
    $v = [];
    $code = sourceWithout($rawCode, strings: true);          // for call/keyword rules
    $withStrings = sourceWithout($rawCode, strings: false);  // for the rule that looks at string keys
    $hit = fn (string $re) => preg_match($re, $code) === 1;

    if ($hit('/\bDB::(table|select|insert|update|delete|statement|unprepared|raw)\b/') && ! in_array($path, ALLOW_RAW_DB, true)) {
        $v[] = 'raw DB facade access bypasses the tenant scope';
    }
    if ($hit('/\bwithoutGlobalScopes?\s*\(/')) {
        $v[] = 'withoutGlobalScope(s) would bypass the tenant scope';
    }
    if ($hit('/\bwithoutTenancy\s*\(/') && ! in_array($path, ALLOW_WITHOUT_TENANCY, true)) {
        $v[] = 'withoutTenancy() used outside the allow-list';
    }
    if ($hit('/\b(forceFill|unguard|unguarded)\s*\(/') && ! in_array($path, ALLOW_FORCE_FILL, true)) {
        $v[] = 'forceFill/unguard used outside the allow-list (mass-assignment guard bypass)';
    }
    if ($hit('/\$guarded\s*=\s*\[\s*\]/')) {
        $v[] = 'empty $guarded makes every attribute mass-assignable';
    }
    if ($hit('/(?:->|::)(create|fill|update|forceFill|insert|upsert)\(\s*\$request->(all|input)\(\s*\)/')) {
        $v[] = 'raw request input passed to a model write';
    }
    if (preg_match('#^Modules/[^/]+/Http/(Controllers|Requests|Middleware)/#', $path) && preg_match('/organisation_id/', $withStrings) === 1) {
        $v[] = 'client-facing HTTP code must not read or accept organisation_id (it comes from the tenant context)';
    }

    return $v;
}

it('no source file in app/ breaks the tenancy rules', function () {
    $problems = [];

    foreach (Finder::create()->files()->name('*.php')->in(base_path('app')) as $file) {
        $path = str_replace('\\', '/', $file->getRelativePathname());
        foreach (architectureViolations($file->getContents(), $path) as $violation) {
            $problems[] = "app/{$path}: {$violation}";
        }
    }

    expect($problems)->toBe([]);
});

it('every model under app/Modules extends the Sportified base model', function () {
    $wrong = [];
    foreach (Finder::create()->files()->name('*.php')->in(base_path('app/Modules'))->path('Models') as $file) {
        $class = 'App\\Modules\\'.str_replace(['/', '.php'], ['\\', ''], $file->getRelativePathname());
        $class = preg_replace('#^App\\\\Modules\\\\#', 'App\\Modules\\', $class);
        if (class_exists($class) && ! is_subclass_of($class, Model::class)) {
            $wrong[] = $class;
        }
    }
    expect($wrong)->toBe([]);
});

describe('each rule detects what it claims to', function () {
    it('flags raw DB access', fn () => expect(architectureViolations('DB::table("x")->get();', 'Modules/A/Queries/X.php'))->not->toBe([]));
    it('flags removing the global scope', fn () => expect(architectureViolations('Event::withoutGlobalScopes()->get();', 'x.php'))->not->toBe([]));
    it('flags withoutTenancy outside the allow-list', fn () => expect(architectureViolations('$t->withoutTenancy("r", fn () => 1);', 'Modules/A/X.php'))->not->toBe([]));
    it('allows withoutTenancy where allow-listed', fn () => expect(architectureViolations('public function withoutTenancy(', 'Core/Tenancy/TenantContext.php'))->toBe([]));
    it('flags forceFill outside the allow-list', fn () => expect(architectureViolations('$m->forceFill([]);', 'Modules/A/X.php'))->not->toBe([]));
    it('flags an empty $guarded', fn () => expect(architectureViolations('protected $guarded = [];', 'x.php'))->not->toBe([]));
    it('flags raw request input in a model write', fn () => expect(architectureViolations('Event::create($request->all());', 'x.php'))->not->toBe([]));
    it('flags organisation_id in client-facing HTTP code', fn () => expect(architectureViolations('$request->input("organisation_id");', 'Modules/A/Http/Controllers/X.php'))->not->toBe([]));
    it('allows organisation_id in resources (output only)', fn () => expect(architectureViolations("'organisation_id' => 1", 'Modules/A/Http/Resources/X.php'))->toBe([]));
});
