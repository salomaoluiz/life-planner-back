import { FileTokenSigner } from './index';
import { envWith } from './index.mocks';
import { FileTokenPayload } from './types';

const now = new Date('2027-01-01T00:00:00Z');
const payload: FileTokenPayload = {
  attachmentId: 'att-1',
  disposition: 'inline',
  exp: Math.floor(now.getTime() / 1000) + 300,
  userId: 'user-1',
  variant: 'original',
};

describe('FileTokenSigner', () => {
  const signer = new FileTokenSigner(envWith());

  it('SHOULD verify the signature of the same payload', () => {
    expect(signer.verify(payload, signer.sign(payload), now)).toBe(true);
  });

  it.each([
    { attachmentId: 'att-2' },
    { variant: 'thumb' as const },
    { disposition: 'attachment' as const },
    { userId: 'user-2' },
    { exp: payload.exp + 1 },
  ])('SHOULD refuse WHEN %p is altered', (change) => {
    expect(signer.verify({ ...payload, ...change }, signer.sign(payload), now)).toBe(false);
  });

  it('SHOULD refuse an expired payload AND a malformed signature', () => {
    expect(signer.verify(payload, signer.sign(payload), new Date('2027-01-01T01:00:00Z'))).toBe(
      false,
    );
    expect(signer.verify(payload, 'short', now)).toBe(false);
  });
});
