import { inject } from '@angular/core';
import { AttachmentDto, BASE_PATH } from '../core/api';

/**
 * Builds links to evidence files. The API address redirects to a short-lived
 * signed link in Cloudflare R2, so it can be used in href and img src.
 * Call from an injection context (a field initializer).
 */
export function injectAttachmentUrl(): (file: AttachmentDto) => string {
  // provideApi(environment.apiBaseUrl) registers the API address as BASE_PATH.
  const basePath = inject(BASE_PATH);
  return (file) => `${basePath}/api/attachments/${file.id}/content`;
}

export function isImageAttachment(file: AttachmentDto): boolean {
  return file.contentType.startsWith('image/');
}

/** File size for people: "240 KB" or "2.4 MB" */
export function formatFileSize(bytes: number): string {
  return bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
