# Stage 11 — Exports

## Implemented
- `GET /api/v1/organisations/{org}/events/{event}/export?format=csv|pdf` (auth, active account, tenant, `fixtures.manage`, throttled 20/min). Returns `{filename, mime, data(base64)}`.
- Content: fixtures (round, match, teams, scores, status, schedule, venue) and standings (server-computed).
- Tenancy: runs inside the organisation context; another organisation's event returns 404. Viewers get 403. Each export is audit-logged.
- CSV: UTF-8 BOM, RFC 4180 quoting, spreadsheet formula-injection neutralisation.
- PDF: dependency-free writer (A4, Helvetica, plain text lines, paginated). dompdf could not be installed in this environment (Composer could not resolve it), so the PDF is deliberately simple: no logos, no tables with borders.
- Frontend: `exports.{ts,supabase.ts,laravel.ts,types.ts}`.

## Removed (not implemented, no longer offered in the UI)
- Excel (.xlsx) and Word (.docx) exports.
- AI-generated match recap (the `match-summary` edge function). Manual recaps remain.

## Tests
Backend 280 passed. Frontend 449 passed.
