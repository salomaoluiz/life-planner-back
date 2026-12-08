import { createHash } from 'crypto';

import { DetectedFileType } from './types';

// Spec 152 FR 5: the type comes from the first bytes, never from the extension or the client's content type.
export function detectFileType(buffer: Buffer): DetectedFileType | null {
  if (buffer.subarray(0, 5).toString('latin1') === '%PDF-') {
    return 'pdf';
  }

  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'jpg';
  }

  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return 'png';
  }

  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('latin1') === 'RIFF' &&
    buffer.subarray(8, 12).toString('latin1') === 'WEBP'
  ) {
    return 'webp';
  }

  return null;
}

// Spec 152 FR 8: the ETag and the integrity hash of a stored original.
export function sha256Hex(buffer: Buffer): string {
  return createHash('sha256').update(buffer).digest('hex');
}
