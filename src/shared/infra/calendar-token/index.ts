import { Injectable } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'crypto';

import { EnvService } from '@shared/infra/env/env.service';

import { ICalendarTokenSigner } from './types';

// A SHA-256 digest is 32 bytes, 43 base64url characters.
const SIGNATURE_LENGTH = 43;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Spec 153 FR 9: the token of a calendar link is `<feedId>.<sig>`. Nothing secret is stored: the signature covers the id
// and the version, so "Generate new link" (version + 1) revokes the old URL at once.
@Injectable()
export class CalendarTokenSigner implements ICalendarTokenSigner {
  constructor(private readonly env: EnvService) {}

  sign(feedId: string, version: number): string {
    return createHmac('sha256', this.env.travelCalendarFeedSecret)
      .update(`trip-calendar:${feedId}:${version}`)
      .digest('base64url');
  }

  verify(feedId: string, version: number, signature: string): boolean {
    if (signature.length !== SIGNATURE_LENGTH) {
      return false;
    }

    return timingSafeEqual(Buffer.from(this.sign(feedId, version)), Buffer.from(signature));
  }
}

export function formatCalendarToken(feedId: string, signature: string): string {
  return `${feedId}.${signature}`;
}

// null for anything that is not `<uuid>.<43 chars>`.
export function parseCalendarToken(token: string): { feedId: string; signature: string } | null {
  const [feedId, signature, ...rest] = token.split('.');

  if (rest.length > 0 || !feedId || !signature) {
    return null;
  }

  return UUID.test(feedId) && signature.length === SIGNATURE_LENGTH ? { feedId, signature } : null;
}
