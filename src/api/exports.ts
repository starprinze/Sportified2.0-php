import * as laravel from "./exports.laravel";

export type { ExportedFile, ExportFormat } from "./exports.types";
export { downloadExportedFile } from "./exports.types";

const impl = () => laravel;
export const exportEventFile: typeof laravel.exportEventFile = (...a) => impl().exportEventFile(...a);
