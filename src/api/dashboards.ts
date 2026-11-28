import * as laravel from "./dashboards.laravel";

export type { ActivityItem, DashboardMatch, OrganizationSummary, OrganizerOverview, PlatformOverview } from "./dashboards.types";

const impl = () => laravel;
export const fetchOrganizerOverview: typeof laravel.fetchOrganizerOverview = (...a) => impl().fetchOrganizerOverview(...a);
export const fetchPlatformOverview: typeof laravel.fetchPlatformOverview = (...a) => impl().fetchPlatformOverview(...a);
