import { FileTokenSigner } from '@shared/infra/file-token';
import { envWith } from '@shared/infra/file-token/index.mocks';

import { signedLink } from './index';

describe('signedLink', () => {
  it('SHOULD build a relative URL whose signature verifies', () => {
    const signer = new FileTokenSigner(envWith());
    const now = new Date('2027-01-01T00:00:00Z');
    const link = signedLink(signer, {
      attachmentId: 'att-1',
      disposition: 'inline',
      now,
      ttlSeconds: 300,
      userId: 'user-1',
      variant: 'thumb',
    });
    const query = new URL(`http://x${link.url}`).searchParams;

    expect(link.url.startsWith('/api/v1/travel/attachments/att-1/file?')).toBe(true);
    expect(link.expiresAt).toEqual(new Date('2027-01-01T00:05:00Z'));
    expect(
      signer.verify(
        {
          attachmentId: 'att-1',
          disposition: 'inline',
          exp: Number(query.get('exp')),
          userId: query.get('uid') as string,
          variant: 'thumb',
        },
        query.get('sig') as string,
        now,
      ),
    ).toBe(true);
  });
});
