import * as laravel from "./home.laravel";

export type { HomeData, HomeSection } from "./home.types";

export const fetchHomeData: typeof laravel.fetchHomeData = (...a) => laravel.fetchHomeData(...a);
