import * as laravel from "./profile.laravel";

export type { PredictionHistoryRow, ProfileOverview } from "./profile.types";

const impl = () => laravel;
export const fetchProfileOverview: typeof laravel.fetchProfileOverview = (...a) => impl().fetchProfileOverview(...a);
export const saveUsername: typeof laravel.saveUsername = (...a) => impl().saveUsername(...a);
