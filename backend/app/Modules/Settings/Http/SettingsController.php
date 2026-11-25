<?php

namespace App\Modules\Settings\Http;

use App\Core\Audit\AuditLogger;
use App\Http\Controllers\Controller;
use App\Modules\Settings\PlatformSetting;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class SettingsController extends Controller
{
    /** Anything that looks like a secret is refused: public settings are readable by every visitor. */
    private const SECRET_LIKE = '/secret|password|passwd|token|private|api[_.-]?key|credential/i';

    /** GET /settings/public?keys[]=a&keys[]=b : only rows flagged public; unknown or private keys are simply absent (null). */
    public function publicValues(Request $request): JsonResponse
    {
        $keys = array_slice(array_filter((array) $request->query('keys', []), 'is_string'), 0, 50);
        $rows = PlatformSetting::query()->whereIn('key', $keys)->where('is_public', true)->pluck('value', 'key');

        return response()->json(['data' => collect($keys)->mapWithKeys(fn ($k) => [$k => $rows[$k] ?? null])]);
    }

    public function save(Request $request, AuditLogger $audit): JsonResponse
    {
        $data = $request->validate(['values' => ['required', 'array', 'min:1', 'max:50'], 'values.*' => ['nullable', 'string', 'max:2000']]);

        foreach ($data['values'] as $key => $value) {
            if (! preg_match('/^[a-z0-9][a-z0-9_.-]{0,79}$/', (string) $key) || preg_match(self::SECRET_LIKE, (string) $key)) {
                return response()->json(['message' => "\"{$key}\" is not an allowed public setting name.", 'code' => 'validation_failed', 'errors' => ['values' => ["Invalid key {$key}"]]], 422);
            }
        }
        foreach ($data['values'] as $key => $value) {
            $setting = PlatformSetting::find($key) ?? tap(new PlatformSetting, fn ($s) => $s->key = $key);
            $setting->value = $value;
            $setting->is_public = true;
            $setting->updated_by = $request->user()->id;
            $setting->save();
        }
        $audit->record('settings.updated', null, ['keys' => array_keys($data['values'])]);

        return response()->json(['data' => $data['values']]);
    }
}
