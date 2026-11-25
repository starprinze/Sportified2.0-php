import { backendFor } from "./backend";
import * as laravel from "./settings.laravel";
import * as supabaseSettings from "./settings.supabase";

// Public, non-secret platform settings (e.g. the Cloudinary cloud name). Never store secrets here: values are readable by every visitor.
// Implementation per module: VITE_API_BACKEND_SETTINGS=laravel (default supabase).

const impl = () => (backendFor("settings") === "laravel" ? laravel : supabaseSettings);

export const getPublicSettings = (keys: string[]): Promise<Record<string, string | null>> => impl().getPublicSettings(keys);
/** Super Admin only (enforced by the server). */
export const savePublicSettings = (values: Record<string, string | null>): Promise<void> => impl().savePublicSettings(values);
