import { randomUUID } from 'node:crypto';

/** Largest evidence file accepted, in bytes (10 MB) */
export const ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024;

/** Most files one timeline event can hold */
export const ATTACHMENTS_PER_EVENT = 10;

/** Photos and PDF reports. Checked against the file's content, not only its name. */
export const ATTACHMENT_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

export const ATTACHMENT_TYPE_PATTERN = new RegExp(
  `^(${ATTACHMENT_TYPES.map((type) => type.replace(/[/+.]/g, '\\$&')).join('|')})$`,
);

/**
 * Object key in the bucket. A random part keeps keys unique; the cleaned file
 * name keeps the bucket readable when browsed in the Cloudflare dashboard.
 */
export function attachmentStorageKey(rcaId: string, eventId: string, fileName: string): string {
  const cleaned =
    fileName
      .normalize('NFKD')
      .replace(/[^\w.-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^[-.]+|-+$/g, '')
      .slice(-80) || 'file';
  return `rcas/${rcaId}/timeline/${eventId}/${randomUUID()}-${cleaned}`;
}
