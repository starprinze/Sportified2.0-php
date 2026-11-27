import { backendFor } from "./backend";
import * as laravel from "./exports.laravel";
import * as supabase from "./exports.supabase";

export type { ExportedFile, ExportFormat } from "./exports.types";
export { downloadExportedFile } from "./exports.types";

const impl = () => (backendFor("exports") === "laravel" ? laravel : supabase);
export const exportEventFile: typeof laravel.exportEventFile = (...a) => impl().exportEventFile(...a);
