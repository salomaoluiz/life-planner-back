import { Injectable } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'crypto';

import { EnvService } from '@shared/infra/env/env.service';

import { IAckSigner } from './types';

// A SHA-256 digest is 32 bytes, 43 base64url characters.
const TOKEN_LENGTH = 43;

// Spec 131 FR 2: the token a Web Push carries so the service worker can confirm one delivery without a session. Nothing is
// stored; it only proves the id came from the server.
@Injectable()
export class AckSigner implements IAckSigner {
  constructor(private readonly env: EnvService) {}

  sign(deliveryId: string): string | undefined {
    const secret = this.env.notificationAckSecret;

    return secret ? createHmac('sha256', secret).update(deliveryId).digest('base64url') : undefined;
  }

  verify(deliveryId: string, token: string): boolean {
    const expected = this.sign(deliveryId);

    if (!expected || token.length !== TOKEN_LENGTH) {
      return false;
    }

    return timingSafeEqual(Buffer.from(expected), Buffer.from(token));
  }
}
