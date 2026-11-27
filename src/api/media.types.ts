export interface GalleryUpload {
  eventId: string;
  file: Blob;
  contentType: string;
  extension: string;
  isVideo: boolean;
  width: number | null;
  height: number | null;
}
