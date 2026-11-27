<?php

namespace App\Modules\Media\Services;

use App\Core\Http\ApiProblem;
use App\Modules\Events\Models\Event;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/**
 * Cloudinary, server side. The browser uploads straight to Cloudinary with a signature made here, so the api secret never
 * reaches it and an upload can only land in the event's own folder. Not claimed to have run against the live service in this
 * repository's tests (HTTP is faked there).
 */
final class Cloudinary
{
    public function configured(): bool
    {
        return filled(config('services.cloudinary.cloud_name')) && filled(config('services.cloudinary.api_key')) && filled(config('services.cloudinary.api_secret'));
    }

    public function cloud(): string
    {
        return (string) config('services.cloudinary.cloud_name');
    }

    public function folderFor(Event $event): string
    {
        return trim((string) config('services.cloudinary.folder', 'sportified'), '/').'/'.$event->getAttribute('organisation_id').'/'.$event->id;
    }

    /** @param array<string, scalar> $params */
    public function sign(array $params): string
    {
        ksort($params);
        $pairs = implode('&', array_map(fn ($k, $v) => "$k=$v", array_keys($params), $params));

        return sha1($pairs.config('services.cloudinary.api_secret'));
    }

    /** @return array{cloud_name:string,api_key:string,timestamp:int,signature:string,folder:string,resource_type:string} */
    public function uploadTicket(string $folder, string $kind): array
    {
        if (! $this->configured()) {
            throw new ApiProblem(503, 'media_not_configured', 'Media uploads are not configured on this server.');
        }
        $ts = time();

        return ['cloud_name' => $this->cloud(), 'api_key' => (string) config('services.cloudinary.api_key'), 'timestamp' => $ts,
            'signature' => $this->sign(['folder' => $folder, 'timestamp' => $ts]), 'folder' => $folder, 'resource_type' => $kind === 'video' ? 'video' : 'image'];
    }

    /** Best effort: returns false (and logs) when Cloudinary cannot be reached, so a failed remote delete never blocks removal. */
    public function destroy(string $publicId, string $kind): bool
    {
        if (! $this->configured()) {
            return false;
        }
        $ts = time();
        try {
            $res = Http::asForm()->timeout(10)->post("https://api.cloudinary.com/v1_1/{$this->cloud()}/".($kind === 'video' ? 'video' : 'image').'/destroy', [
                'public_id' => $publicId, 'timestamp' => $ts, 'api_key' => config('services.cloudinary.api_key'),
                'signature' => $this->sign(['public_id' => $publicId, 'timestamp' => $ts]),
            ]);

            return $res->successful() && ($res->json('result') === 'ok' || $res->json('result') === 'not found');
        } catch (\Throwable $e) {
            Log::warning('Cloudinary destroy failed', ['public_id' => $publicId, 'error' => $e->getMessage()]);

            return false;
        }
    }

    /** A delivery URL we accept: https, exactly our cloud, and containing the public id. */
    public function ownsUrl(string $url, string $publicId): bool
    {
        $p = parse_url($url);

        return ($p['scheme'] ?? '') === 'https' && ($p['host'] ?? '') === 'res.cloudinary.com'
            && str_starts_with($p['path'] ?? '', '/'.$this->cloud().'/') && str_contains(urldecode($p['path'] ?? ''), $publicId);
    }
}
