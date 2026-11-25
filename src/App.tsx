import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Suspense } from "react";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { LoadingState } from "@/components/system";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/hooks/useAuth";
import { ThemeProvider } from "@/hooks/useTheme";
import { RoleAwareRedirect } from "@/components/RoleAwareRedirect";
import Layout from "@/components/Layout";
import AdminGuard from "@/components/AdminGuard";
import SuperAdminGuard from "@/components/SuperAdminGuard";
import { lazyWithRetry } from "@/lib/moduleLoadRecovery";
import Index from "./pages/Index";
import Login from "./pages/Login";
import NotFound from "./pages/NotFound";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";

// Lazy-load secondary public pages
const EventBracket = lazyWithRetry(() => import("./pages/EventBracket"));
const Matches = lazyWithRetry(() => import("./pages/Matches"));
const Predictions = lazyWithRetry(() => import("./pages/Predictions"));
const Fixtures = lazyWithRetry(() => import("./pages/Fixtures"));
const Gallery = lazyWithRetry(() => import("./pages/Gallery"));
const TeamProfile = lazyWithRetry(() => import("./pages/TeamProfile"));
const Leaderboard = lazyWithRetry(() => import("./pages/Leaderboard"));
const Profile = lazyWithRetry(() => import("./pages/Profile"));
const About = lazyWithRetry(() => import("./pages/About"));
const Events = lazyWithRetry(() => import("./pages/Events"));

// Role-specific layouts (independent navigation per experience)
const SuperAdminLayout = lazyWithRetry(() => import("./components/layouts/SuperAdminLayout"));
const OrganizerLayout = lazyWithRetry(() => import("./components/layouts/OrganizerLayout"));

// Super admin pages
const SuperAdminDashboard = lazyWithRetry(() => import("./pages/super-admin/SuperAdminDashboard"));
const SuperAdminAnalytics = lazyWithRetry(() => import("./pages/super-admin/SuperAdminAnalytics"));
const SuperAdminReports = lazyWithRetry(() => import("./pages/super-admin/SuperAdminReports"));
const RolesPermissions = lazyWithRetry(() => import("./pages/super-admin/RolesPermissions"));

// Organizer pages
const OrgDashboard = lazyWithRetry(() => import("./pages/org/OrgDashboard"));
const OrgSettings = lazyWithRetry(() => import("./pages/org/OrgSettings"));
const OrgGallery = lazyWithRetry(() => import("./pages/org/OrgGallery"));
const OrgPredictions = lazyWithRetry(() => import("./pages/org/OrgPredictions"));
const OrgLiveControl = lazyWithRetry(() => import("./pages/org/OrgLiveControl"));
const OrgLeaderboard = lazyWithRetry(() => import("./pages/org/OrgLeaderboard"));

// Shared management pages (org-scoped for organizers, global for super admins)
const AdminEvents = lazyWithRetry(() => import("./pages/admin/AdminEvents"));
const AdminTeams = lazyWithRetry(() => import("./pages/admin/AdminTeams"));
const AdminFixtures = lazyWithRetry(() => import("./pages/admin/AdminFixtures"));
const AdminSettings = lazyWithRetry(() => import("./pages/admin/AdminSettings"));
const AdminUsers = lazyWithRetry(() => import("./pages/admin/AdminUsers"));
const AdminOrganizations = lazyWithRetry(() => import("./pages/admin/AdminOrganizations"));
const AdminApplications = lazyWithRetry(() => import("./pages/admin/AdminApplications"));
const StartOrganisation = lazyWithRetry(() => import("./pages/StartOrganisation"));
const AdminNotifications = lazyWithRetry(() => import("./pages/admin/AdminNotifications"));

const queryClient = new QueryClient();

const PageFallback = () => (
  <div className="container py-8">
    <LoadingState rows={3} label="Loading page" />
  </div>
);

const App = () => (
  <QueryClientProvider client={queryClient}>
    <ThemeProvider>
      <TooltipProvider>
        <Sonner />
        <BrowserRouter>
          <AuthProvider>
            <Suspense fallback={<PageFallback />}>
              <Routes>
                <Route path="/login" element={<Login />} />
                <Route path="/admin/login" element={<Login />} />
                <Route path="/forgot-password" element={<ForgotPassword />} />
                <Route path="/reset-password" element={<ResetPassword />} />

                {/* ----- Viewer experience (public) ----- */}
                <Route element={<Layout />}>
                  <Route path="/" element={<Index />} />
                  <Route path="/about" element={<About />} />
                  <Route path="/events" element={<Events />} />
                  <Route path="/matches" element={<Matches />} />
                  <Route path="/live" element={<Matches />} />
                  <Route path="/predictions" element={<Predictions />} />
                  <Route path="/fixtures" element={<Fixtures />} />
                  <Route path="/gallery" element={<Gallery />} />
                  <Route path="/events/:id" element={<EventBracket />} />
                  <Route path="/events/:id/leaderboard" element={<EventBracket defaultTab="leaderboard" />} />
                  <Route path="/events/:id/predictions" element={<EventBracket defaultTab="predictions" />} />
                  <Route path="/teams/:id" element={<TeamProfile />} />
                  <Route path="/leaderboard" element={<Leaderboard />} />
                  <Route path="/profile" element={<Profile />} />
                  <Route path="*" element={<NotFound />} />
                </Route>

                {/* Organization onboarding: separate from the organizer area, needs only an account */}
                <Route path="/start-an-organisation" element={<StartOrganisation />} />

                {/* ----- Super Admin experience ----- */}
                <Route
                  path="/super-admin"
                  element={
                    <SuperAdminGuard>
                      <SuperAdminLayout />
                    </SuperAdminGuard>
                  }
                >
                  <Route index element={<SuperAdminDashboard />} />
                  <Route path="organizations" element={<AdminOrganizations />} />
                  <Route path="applications" element={<AdminApplications />} />
                  <Route path="events" element={<AdminEvents />} />
                  <Route path="teams" element={<AdminTeams />} />
                  <Route path="matches" element={<AdminFixtures />} />
                  <Route path="live" element={<OrgLiveControl />} />
                  <Route path="predictions" element={<OrgPredictions />} />
                  <Route path="leaderboard" element={<OrgLeaderboard />} />
                  <Route path="gallery" element={<OrgGallery />} />
                  <Route path="users" element={<AdminUsers />} />
                  <Route path="roles" element={<RolesPermissions />} />
                  <Route path="analytics" element={<SuperAdminAnalytics />} />
                  <Route path="reports" element={<SuperAdminReports />} />
                  <Route path="notifications" element={<AdminNotifications />} />
                  <Route path="settings" element={<AdminSettings />} />
                </Route>

                {/* ----- Organizer experience ----- */}
                <Route
                  path="/organizer"
                  element={
                    <AdminGuard>
                      <OrganizerLayout />
                    </AdminGuard>
                  }
                >
                  <Route index element={<OrgDashboard />} />
                  <Route path="events" element={<AdminEvents />} />
                  <Route path="teams" element={<AdminTeams />} />
                  <Route path="matches" element={<AdminFixtures />} />
                  <Route path="live" element={<OrgLiveControl />} />
                  <Route path="predictions" element={<OrgPredictions />} />
                  <Route path="leaderboard" element={<OrgLeaderboard />} />
                  <Route path="gallery" element={<OrgGallery />} />
                  <Route path="notifications" element={<AdminNotifications />} />
                  <Route path="settings" element={<OrgSettings />} />
                </Route>

                {/* ----- Backward-compatible redirects -----
                    Every legacy /admin/* path is role-aware: Super Admins land in the
                    platform area, organizers in their own workspace. Pages that only exist
                    for Super Admins send organizers to their dashboard (never to a dead end).
                    The target routes keep their own guards; this is navigation, not authorisation. */}
                <Route path="/admin" element={<RoleAwareRedirect superAdminTo="/super-admin" organizerTo="/organizer" />} />
                <Route path="/admin/dashboard" element={<RoleAwareRedirect superAdminTo="/super-admin" organizerTo="/organizer" />} />
                <Route path="/admin/events" element={<RoleAwareRedirect superAdminTo="/super-admin/events" organizerTo="/organizer/events" />} />
                <Route path="/admin/teams" element={<RoleAwareRedirect superAdminTo="/super-admin/teams" organizerTo="/organizer/teams" />} />
                <Route path="/admin/fixtures" element={<RoleAwareRedirect superAdminTo="/super-admin/matches" organizerTo="/organizer/matches" />} />
                <Route path="/admin/matches" element={<RoleAwareRedirect superAdminTo="/super-admin/matches" organizerTo="/organizer/matches" />} />
                <Route path="/admin/notifications" element={<RoleAwareRedirect superAdminTo="/super-admin/notifications" organizerTo="/organizer/notifications" />} />
                <Route path="/admin/settings" element={<RoleAwareRedirect superAdminTo="/super-admin/settings" organizerTo="/organizer/settings" />} />
                <Route path="/admin/organizations" element={<RoleAwareRedirect superAdminTo="/super-admin/organizations" organizerTo="/organizer/settings" />} />
                <Route path="/admin/users" element={<RoleAwareRedirect superAdminTo="/super-admin/users" organizerTo="/organizer" />} />
                <Route path="/org" element={<Navigate to="/organizer" replace />} />
              </Routes>
            </Suspense>
          </AuthProvider>
        </BrowserRouter>
      </TooltipProvider>
    </ThemeProvider>
  </QueryClientProvider>
);

export default App;
