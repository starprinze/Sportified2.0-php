import * as laravel from "./settings.laravel";

// Public, non-secret platform settings (e.g. the Cloudinary cloud name). Never store secrets here: values are readable by every visitor.
//

const impl = () => laravel;

export const getPublicSettings = (keys: string[]): Promise<Record<string, string | null>> => impl().getPublicSettings(keys);
/** Super Admin only (enforced by the server). */
export const savePublicSettings = (values: Record<string, string | null>): Promise<void> => impl().savePublicSettings(values);
