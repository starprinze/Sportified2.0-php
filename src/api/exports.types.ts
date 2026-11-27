export type ExportFormat = "pdf" | "csv";
export interface ExportedFile { filename: string; mime: string; /** base64 */ data: string }

/** Offers a generated file to the browser as a download. */
export function downloadExportedFile(file: ExportedFile): void {
  const bin = Uint8Array.from(atob(file.data), (c) => c.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bin], { type: file.mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = file.filename;
  a.click();
  URL.revokeObjectURL(url);
}
