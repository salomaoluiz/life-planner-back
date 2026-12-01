import { ForbiddenException } from '@nestjs/common';

import { DataSourceAccess } from './index';

const findAssetsByOwners = jest.fn();
const setup = new DataSourceAccess({ findAssetsByOwners } as never);

describe('DataSourceAccess.assertInvestor', () => {
  it('SHOULD pass WHEN the user reads at least one active asset', async () => {
    findAssetsByOwners.mockResolvedValue([{ id: 'a1' }]);

    await expect(
      setup.assertInvestor([{ owner: 'USER', ownerId: 'u1' } as never]),
    ).resolves.toBeUndefined();
    expect(findAssetsByOwners).toHaveBeenCalledWith([{ owner: 'USER', ownerId: 'u1' }], 'ACTIVE');
  });

  it('SHOULD answer 403 WHEN the user reads no active asset', async () => {
    findAssetsByOwners.mockResolvedValue([]);

    await expect(setup.assertInvestor([])).rejects.toBeInstanceOf(ForbiddenException);
  });
});
