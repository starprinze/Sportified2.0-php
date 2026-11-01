// Files that still import the Supabase client directly. This list may only SHRINK:
// migrate a file to "@/api" (see docs/data-access-layer.md), then delete its line here.
// New files are never added; the lint rule in eslint.config.js enforces that.
export const DIRECT_BACKEND_BACKLOG = [
  "src/components/CreateOrganization.tsx",
  "src/components/EventGallery.tsx",
  "src/lib/bracket.ts",
  "src/lib/cloudinary.ts",
  "src/lib/groups.ts",
  "src/lib/liveStreams.ts",
  "src/lib/matchLifecycle.ts",
  "src/lib/players.ts",
  "src/pages/admin/AdminEvents.tsx",
  "src/pages/admin/AdminFixtures.tsx",
  "src/pages/admin/AdminNotifications.tsx",
  "src/pages/admin/AdminOrganizations.tsx",
  "src/pages/admin/AdminSettings.tsx",
  "src/pages/admin/AdminTeams.tsx",
  "src/pages/admin/AdminUsers.tsx",
  "src/pages/org/OrgGallery.tsx",
  "src/pages/org/OrgLeaderboard.tsx",
  "src/pages/org/OrgLiveControl.tsx",
  "src/pages/org/OrgPredictions.tsx",
  "src/pages/org/OrgSettings.tsx",
  "src/pages/super-admin/SuperAdminAnalytics.tsx",
  "src/pages/super-admin/SuperAdminReports.tsx",
];
