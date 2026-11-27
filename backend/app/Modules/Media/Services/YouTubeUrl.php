<?php

namespace App\Modules\Media\Services;

/** Server-side twin of src/lib/youtube.ts: only an exact allow-listed host and an 11-character id are accepted. */
final class YouTubeUrl
{
    private const HOSTS = ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be', 'www.youtu.be', 'youtube-nocookie.com', 'www.youtube-nocookie.com'];

    private const ID_PREFIXES = ['embed', 'live', 'shorts', 'v'];

    /** @return array{id: string, url: string}|null */
    public static function parse(string $input): ?array
    {
        $raw = trim($input);
        if ($raw === '' || preg_match('/[<>"\'`\s\x00-\x1f]/', $raw)) {
            return null;
        }
        if (preg_match('/^([a-z][a-z0-9+.-]*):/i', $raw, $m)) {
            if (! in_array(strtolower($m[1]), ['http', 'https'], true) || ! preg_match('#^https?://#i', $raw)) {
                return null;
            }
            $candidate = $raw;
        } else {
            $candidate = 'https://'.$raw;
        }
        $p = parse_url($candidate);
        if ($p === false || ! isset($p['host']) || isset($p['user']) || isset($p['pass'])) {
            return null;
        }
        $host = strtolower($p['host']);
        if (! in_array($host, self::HOSTS, true) || (isset($p['port']) && ! in_array($p['port'], [80, 443], true))) {
            return null;
        }
        $segments = array_values(array_filter(explode('/', $p['path'] ?? ''), fn ($s) => $s !== ''));
        $id = null;
        if ($host === 'youtu.be' || $host === 'www.youtu.be') {
            $id = $segments[0] ?? null;
        } elseif (($segments[0] ?? null) === 'watch') {
            parse_str($p['query'] ?? '', $q);
            $id = is_string($q['v'] ?? null) ? $q['v'] : null;
        } elseif (isset($segments[1]) && in_array($segments[0], self::ID_PREFIXES, true)) {
            $id = $segments[1];
        }

        return $id !== null && preg_match('/^[A-Za-z0-9_-]{11}$/', $id) ? ['id' => $id, 'url' => 'https://www.youtube.com/watch?v='.$id] : null;
    }
}
