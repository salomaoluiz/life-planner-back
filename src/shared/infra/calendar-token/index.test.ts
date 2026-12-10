import { randomUUID } from 'crypto';

import { CalendarTokenSigner, formatCalendarToken, parseCalendarToken } from './index';
import { envWith } from './index.mocks';

describe('CalendarTokenSigner', () => {
  const signer = new CalendarTokenSigner(envWith());
  const feedId = randomUUID();

  it('SHOULD sign 43 characters AND verify the same id and version', () => {
    const signature = signer.sign(feedId, 1);

    expect(signature).toHaveLength(43);
    expect(signer.verify(feedId, 1, signature)).toBe(true);
  });

  it.each([
    { id: randomUUID(), version: 1 },
    { id: feedId, version: 2 },
  ])('SHOULD refuse WHEN %p differs from the signed one', ({ id, version }) => {
    expect(signer.verify(id, version, signer.sign(feedId, 1))).toBe(false);
  });

  it('SHOULD refuse a short signature AND another secret', () => {
    expect(signer.verify(feedId, 1, 'short')).toBe(false);
    expect(
      new CalendarTokenSigner(envWith('another-secret-0123456789-abcdefghij')).verify(
        feedId,
        1,
        signer.sign(feedId, 1),
      ),
    ).toBe(false);
  });
});

describe('calendar token format', () => {
  const feedId = randomUUID();
  const signature = new CalendarTokenSigner(envWith()).sign(feedId, 1);

  it('SHOULD roundtrip format and parse', () => {
    expect(parseCalendarToken(formatCalendarToken(feedId, signature))).toEqual({
      feedId,
      signature,
    });
  });

  it.each(['', 'nodot', `${feedId}.short`, `not-a-uuid.${signature}`, `${feedId}.${signature}.x`])(
    'SHOULD reject the malformed token %p',
    (token) => {
      expect(parseCalendarToken(token)).toBeNull();
    },
  );
});
