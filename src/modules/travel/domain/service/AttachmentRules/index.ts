import { AttachmentExtension } from '@travel/domain/entity/TripBookingAttachmentEntity';

export const ATTACHMENT_NAME_MAX = 120;

const CONTENT_TYPES: Record<AttachmentExtension, string> = {
  jpg: 'image/jpeg',
  pdf: 'application/pdf',
  png: 'image/png',
  webp: 'image/webp',
};

export interface QuotaState {
  limitBytes: number;
  usedBytes: number;
  warn: boolean;
}

// Spec 152 FR 5/8: the stored extension follows the detected type.
export function buildKeys(id: string, now: Date): { storageKey: string; thumbKey: string } {
  const year = String(now.getUTCFullYear());
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  const storageKey = `travel/bookings/${year}/${month}/${id}`;

  return { storageKey, thumbKey: `${storageKey}.thumb.webp` };
}
export function contentTypeFor(extension: AttachmentExtension): string {
  return CONTENT_TYPES[extension];
}
export function isImage(extension: AttachmentExtension): boolean {
  return extension !== 'pdf';
}

function hasControlCharacter(value: string): boolean {
  return [...value].some((char) => {
    const code = char.charCodeAt(0);

    return code <= 0x1f || code === 0x7f;
  });
}
// FR 19: 1–120 characters after trim, no `/`, `\` or control characters; `null` when it does not qualify.
export function normalizeName(raw: string): null | string {
  const name = raw.trim();

  if (
    name.length < 1 ||
    name.length > ATTACHMENT_NAME_MAX ||
    /[/\\]/.test(name) ||
    hasControlCharacter(name)
  ) {
    return null;
  }

  return name;
}
// FR 19: the file name without its extension, trimmed to 120; `null` falls to the caller's default.
export function initialName(fileName: string | undefined): null | string {
  if (!fileName) {
    return null;
  }

  const base = fileName.split(/[/\\]/).pop() ?? '';
  const dot = base.lastIndexOf('.');
  const stem = (dot > 0 ? base.slice(0, dot) : base)
    .split('')
    .filter((char) => !hasControlCharacter(char))
    .join('')
    .trim()
    .slice(0, ATTACHMENT_NAME_MAX)
    .trim();

  return stem.length > 0 ? stem : null;
}
// FR 13: `warn` at or above `warnPercent` of the limit.
export function exceedsBookingLimit(count: number, max: number): boolean {
  return count >= max;
}
export function quotaState(usedBytes: number, limitBytes: number, warnPercent: number): QuotaState {
  return { limitBytes, usedBytes, warn: usedBytes * 100 >= limitBytes * warnPercent };
}
export function wouldExceedQuota(usedBytes: number, addBytes: number, limitBytes: number): boolean {
  return usedBytes + addBytes > limitBytes;
}
