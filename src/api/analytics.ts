import * as laravel from "./analytics.laravel";

export type { PlatformAnalytics, PredictionActivity } from "./analytics.types";

const impl = () => laravel;
export const fetchPredictionActivity: typeof laravel.fetchPredictionActivity = (...a) => impl().fetchPredictionActivity(...a);
export const countMediaByEvent: typeof laravel.countMediaByEvent = (...a) => impl().countMediaByEvent(...a);
export const fetchPlatformAnalytics: typeof laravel.fetchPlatformAnalytics = (...a) => impl().fetchPlatformAnalytics(...a);
