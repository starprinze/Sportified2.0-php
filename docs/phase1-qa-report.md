# Phase 1 QA report

Build under test: HEAD of this repository. Tooling: `qa/` (headless Chromium 153, axe-core 4.14, mocked API).

## Automated results (final run)

| Check | Result |
|---|---|
| Typecheck (`tsc -p tsconfig.app.json`) | pass |
| Unit/component tests | 380 / 380 pass (36 files) |
| Lint | 14 errors, all in `supabase/functions/*` (existing backend, deliberately untouched); 16 warnings (react-refresh, exhaustive-deps) |
| Data-access boundary | 0 files outside `src/api` import the Supabase client |
| Production build | pass; entry 265 KB (81 KB gzip) + vendor-react 165 KB + vendor-supabase 220 KB |
| Visual/a11y suite, normal data | 228 captures (every page x 375/768/1280 px x light/dark, plus dialogs): 0 failed loads, 0 console errors, 0 horizontal overflow, 0 clipped content, 0 axe A/AA violations |
| Error mode (all requests fail) | 0 console errors, 0 axe violations, every screen has a heading and a retry |

## What a person (me, via screenshots) actually looked at

Organizer and Super Admin dashboards (dark, desktop + mobile); Events and Teams (dark, desktop + mobile); mobile Fixtures,
Live control, Users, event gallery (visitor, organizer, admin); light-theme dashboard, Users and Live-control dialog (desktop);
error, empty and loading states (mobile); top of the mobile home page; the social preview image.

**Not looked at:** the remaining ~200 captures, including all 768 px (tablet) captures, most light-theme captures, desktop views
of most management pages, and the dashboards' empty states. These need a human pass, ideally on real phones and tablets, with a
keyboard and a screen reader.

## Defects found by this QA and fixed

- Mobile clipping on Teams (grid with no explicit single-column track; silently hidden by the shell). Same pattern fixed in 4 other places.
- Unnamed dropdowns and an icon-only button; nav link label not containing its visible text; wide tables not keyboard-scrollable.
- Home ticker: unreachable content under reduced motion; loop copy announced twice by screen readers.
- Event page reported a failed request as "Event not found".
- Bare "Loading…" text on first load; some error screens had no heading.

## Known gaps (not caused by this work)

- `CreateOrganization` is unreachable: `AdminGuard` (unchanged from the original) blocks any signed-in user without an organization,
  so self-service organization creation cannot happen. Needs a product decision.
- Gallery upload/delete is limited to platform Super Admins (`isAdmin`), as in the original; organizers cannot manage their own galleries.
- `BracketView` match cards still use the old rounded style.
- The Users table is horizontally scrollable on phones rather than reflowed.
- `og:image` must become an absolute URL once a domain exists.
