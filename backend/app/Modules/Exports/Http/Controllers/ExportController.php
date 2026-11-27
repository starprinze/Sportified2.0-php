<?php

namespace App\Modules\Exports\Http\Controllers;

use App\Core\Audit\AuditLogger;
use App\Http\Controllers\Controller;
use App\Modules\Events\Models\Event;
use App\Modules\Exports\Services\Csv;
use App\Modules\Exports\Services\SimplePdf;
use App\Modules\Matches\Models\GameMatch;
use App\Modules\Permissions\RoleMatrix;
use App\Modules\Standings\StandingsCalculator;
use App\Modules\Teams\Models\EventTeam;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Str;

/** Stage 11: fixtures + standings export. Runs inside the tenant context, so only the caller's organisation is readable. */
final class ExportController extends Controller
{
    public function event(Request $request, string $event, StandingsCalculator $calc, AuditLogger $audit): JsonResponse
    {
        Gate::authorize(RoleMatrix::FIXTURES_MANAGE);
        $format = $request->query('format', 'csv');
        abort_unless(in_array($format, ['csv', 'pdf'], true), 422, 'Unsupported format. Use csv or pdf.');
        $found = Event::findOrFail($event);

        $names = EventTeam::where('event_id', $found->id)->pluck('name', 'id');
        $fixtures = GameMatch::where('event_id', $found->id)->orderBy('scheduled_at')->orderBy('round')->orderBy('match_number')->get()->map(fn ($m) => [
            $m->round, $m->match_number, $names[$m->entry_a_id] ?? 'TBD', $names[$m->entry_b_id] ?? 'TBD',
            $m->score_a, $m->score_b, $m->status, $m->scheduled_at?->toIso8601String(), $m->venue,
        ])->all();
        $standings = array_map(fn ($r) => [$r['rank'], $r['name'], $r['played'], $r['wins'], $r['draws'], $r['losses'], $r['points_for'], $r['points_against'], $r['diff'], $r['points']], $calc->forEvent($found));

        $fh = ['Round', 'Match', 'Team A', 'Team B', 'Score A', 'Score B', 'Status', 'Scheduled', 'Venue'];
        $sh = ['Rank', 'Team', 'P', 'W', 'D', 'L', 'For', 'Against', 'Diff', 'Pts'];
        $slug = Str::slug($found->name) ?: 'event';

        if ($format === 'csv') {
            $body = Csv::render([['Fixtures'], $fh, ...$fixtures, [], ['Standings'], $sh, ...$standings]);
            $mime = 'text/csv';
        } else {
            $lines = [[$found->name, 16, true], ['', 8], ['Standings', 12, true], [implode('  |  ', $sh), 9, true]];
            foreach ($standings as $r) {
                $lines[] = [implode('  |  ', $r), 9];
            }
            $lines[] = ['', 8];
            $lines[] = ['Fixtures', 12, true];
            $lines[] = [implode('  |  ', $fh), 9, true];
            foreach ($fixtures as $r) {
                $lines[] = [implode('  |  ', array_map(fn ($v) => (string) ($v ?? '-'), $r)), 8];
            }
            $body = SimplePdf::render($found->name, $lines);
            $mime = 'application/pdf';
        }
        $audit->record('event.exported', $found, ['format' => $format]);

        return response()->json(['data' => ['filename' => "{$slug}-{$format}.{$format}", 'mime' => $mime, 'data' => base64_encode($body)]]);
    }
}
