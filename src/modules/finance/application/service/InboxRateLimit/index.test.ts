import { InboxRateLimit } from './index';

describe('InboxRateLimit', () => {
  it('SHOULD allow 60 requests per token in one hour AND refuse the 61st with the wait', () => {
    const limiter = new InboxRateLimit();
    const start = new Date('2026-12-17T12:00:00.000Z');

    for (let index = 0; index < 60; index += 1) {
      expect(limiter.check('token-1', new Date(start.getTime() + index * 1000)).allowed).toBe(true);
    }

    const blocked = limiter.check('token-1', new Date(start.getTime() + 60_000));

    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBe(3540);
  });

  it('SHOULD count each token separately', () => {
    const limiter = new InboxRateLimit();
    const start = new Date('2026-12-17T12:00:00.000Z');

    for (let index = 0; index < 3; index += 1) {
      limiter.check('token-1', start, 3, 60_000);
    }

    expect(limiter.check('token-1', start, 3, 60_000).allowed).toBe(false);
    expect(limiter.check('token-2', start, 3, 60_000).allowed).toBe(true);
  });

  it('SHOULD free the slot once the window passes', () => {
    const limiter = new InboxRateLimit();
    const start = new Date('2026-12-17T12:00:00.000Z');

    limiter.check('token-1', start, 1, 60_000);
    expect(limiter.check('token-1', new Date(start.getTime() + 30_000), 1, 60_000)).toMatchObject({
      allowed: false,
      retryAfterSeconds: 30,
    });
    expect(limiter.check('token-1', new Date(start.getTime() + 60_000), 1, 60_000).allowed).toBe(
      true,
    );
  });
});
