import { Injectable } from '@nestjs/common';

import {
  INBOX_EXTERNAL_RATE_LIMIT,
  INBOX_EXTERNAL_RATE_WINDOW_MS,
} from '@finance/domain/service/InboxExternal';

export interface InboxRateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

// Spec 165 FR 29: 60 creates per hour per token, in memory (single API instance, like the quote refresh cooldown and
// the calendar feed limiter). Every request that passes validation and owner access calls `check`, so created items,
// deduplicated 200 answers and later `INBOX_FULL` refusals all count; the controller sends `Retry-After` on 429.
@Injectable()
export class InboxRateLimit {
  private readonly calls = new Map<string, number[]>();

  check(
    tokenId: string,
    now: Date,
    limit: number = INBOX_EXTERNAL_RATE_LIMIT,
    windowMs: number = INBOX_EXTERNAL_RATE_WINDOW_MS,
  ): InboxRateLimitResult {
    const nowMs = now.getTime();
    const cutoff = nowMs - windowMs;
    const recent = (this.calls.get(tokenId) ?? []).filter((time) => time > cutoff);

    if (recent.length >= limit) {
      this.calls.set(tokenId, recent);
      const waitMs = recent[0] + windowMs - nowMs;

      return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil(waitMs / 1000)) };
    }

    recent.push(nowMs);
    this.calls.set(tokenId, recent);

    return { allowed: true, retryAfterSeconds: 0 };
  }
}
