import { Injectable } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'crypto';

import { EnvService } from '@shared/infra/env/env.service';

import { FileTokenPayload, IFileTokenSigner } from './types';

// Spec 152 FR 16: signs the short-lived links that browsers, system viewers and share sheets can open without the JWT.
@Injectable()
export class FileTokenSigner implements IFileTokenSigner {
  constructor(private readonly env: EnvService) {}

  sign(payload: FileTokenPayload): string {
    return createHmac('sha256', this.env.fileUrlSecret)
      .update(
        [
          payload.attachmentId,
          payload.variant,
          payload.disposition,
          payload.userId,
          payload.exp,
        ].join('|'),
      )
      .digest('base64url');
  }

  verify(payload: FileTokenPayload, signature: string, now: Date = new Date()): boolean {
    if (payload.exp * 1000 <= now.getTime()) {
      return false;
    }

    const expected = Buffer.from(this.sign(payload));
    const given = Buffer.from(signature);

    return expected.length === given.length && timingSafeEqual(expected, given);
  }
}
