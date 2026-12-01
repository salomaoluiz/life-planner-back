import { AckSigner } from './index';
import { envWith } from './index.mocks';

describe('AckSigner', () => {
  it('SHOULD sign deterministically as 43 base64url characters', () => {
    const signer = new AckSigner(envWith());
    const token = signer.sign('delivery-1');

    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(signer.sign('delivery-1')).toBe(token);
    expect(signer.sign('delivery-2')).not.toBe(token);
  });

  it('SHOULD verify only the token of the same delivery id', () => {
    const signer = new AckSigner(envWith());
    const token = signer.sign('delivery-1') as string;

    expect(signer.verify('delivery-1', token)).toBe(true);
    expect(signer.verify('delivery-2', token)).toBe(false);
    expect(
      signer.verify('delivery-1', `${token.slice(0, 42)}${token.endsWith('A') ? 'B' : 'A'}`),
    ).toBe(false);
  });

  it('SHOULD reject a token of another length', () => {
    expect(new AckSigner(envWith()).verify('delivery-1', 'short')).toBe(false);
  });

  it('SHOULD not sign or verify WHEN the secret is not set', () => {
    const signer = new AckSigner(envWith(''));

    expect(signer.sign('delivery-1')).toBeUndefined();
    expect(signer.verify('delivery-1', 'x'.repeat(43))).toBe(false);
  });

  it('SHOULD not verify a token signed with another secret', () => {
    const token = new AckSigner(envWith('another-secret-0123456789')).sign('delivery-1') as string;

    expect(new AckSigner(envWith()).verify('delivery-1', token)).toBe(false);
  });
});
