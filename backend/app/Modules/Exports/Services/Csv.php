<?php

namespace App\Modules\Exports\Services;

/** RFC 4180 CSV with spreadsheet formula-injection protection. */
final class Csv
{
    public static function cell(mixed $v): string
    {
        $s = (string) ($v ?? '');
        if ($s !== '' && in_array($s[0], ['=', '+', '-', '@', "\t", "\r"], true) && ! is_numeric($s)) {
            $s = "'".$s;
        }

        return '"'.str_replace('"', '""', $s).'"';
    }

    /** @param  list<list<mixed>>  $rows */
    public static function render(array $rows): string
    {
        return "\xEF\xBB\xBF".implode("\r\n", array_map(fn ($r) => implode(',', array_map(self::cell(...), $r)), $rows))."\r\n";
    }
}
