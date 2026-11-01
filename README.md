# Sportified

Multi-sport tournament management for schools, universities, clubs, communities, independent organisers and professional organisations. Organisations run their own competitions, teams, players, fixtures and results; followers watch live scores, brackets and standings, make predictions and climb leaderboards.

Design direction: **Midnight Precision** (Royal Violet × Titanium Silver).

## Status

| Phase | Scope | State |
|---|---|---|
| 1 | Frontend foundation: redesign, public pages, Organizer and Super Admin dashboards, data-access layer | In progress |
| 2 | Replace Supabase with a Laravel + MySQL backend (Sanctum, Spatie Permission, multi-tenancy, REST API) | Not started |
| 3 | Realtime scores, YouTube Live backend, notifications, statistics, hardening, launch | Not started |

YouTube Live: the embed-only frontend is built; its backend is pending Phase 2.
The original Supabase project is no longer accessible, so its data is treated as unrecovered.

## Stack (frontend)

React 18, Vite, TypeScript, Tailwind CSS, shadcn/ui, React Router, TanStack Query. Backend today: Supabase (being replaced).

## Run locally

```bash
cp .env.example .env   # fill in values; never commit .env
npm ci
npm run dev            # http://localhost:8080
npm test               # unit and component tests
npm run build
```

## Data access

UI code must not call Supabase directly. Go through `src/api/*`; see `docs/data-access-layer.md`.
