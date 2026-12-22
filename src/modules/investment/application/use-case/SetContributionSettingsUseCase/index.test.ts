import { ForbiddenException, UnprocessableEntityException } from '@nestjs/common';

import { allocationOwners } from '@investment/domain/entity/mocks/allocation.fixture';

import { setup, spies } from './index.mocks';

const base = {
  accessibleOwners: allocationOwners,
  maxAssets: 3,
  minBlockCents: 70_000,
  ownerId: 'fam',
};

describe('SetContributionSettingsUseCase', () => {
  it('SHOULD remember the settings of the owner', async () => {
    spies.upsertSettings.mockResolvedValue({
      maxAssetPortfolioBp: null,
      maxAssets: 3,
      minBlockCents: 70_000,
    });

    expect(await setup.execute(base)).toEqual({
      maxAssetPortfolioBp: null,
      maxAssets: 3,
      minBlockCents: 70_000,
    });
    expect(spies.upsertSettings).toHaveBeenCalledWith(allocationOwners[2], {
      maxAssetPortfolioBp: undefined,
      maxAssets: 3,
      minBlockCents: 70_000,
    });
  });

  it('SHOULD save the portfolio limit, clear it with null AND refuse values outside 1..10000 (spec 170)', async () => {
    spies.upsertSettings.mockResolvedValue({
      maxAssetPortfolioBp: 1000,
      maxAssets: 3,
      minBlockCents: 70_000,
    });

    await setup.execute({ ...base, maxAssetPortfolioBp: 1000 });
    await setup.execute({ ...base, maxAssetPortfolioBp: null });

    expect(spies.upsertSettings).toHaveBeenNthCalledWith(
      1,
      allocationOwners[2],
      expect.objectContaining({ maxAssetPortfolioBp: 1000 }),
    );
    expect(spies.upsertSettings).toHaveBeenNthCalledWith(
      2,
      allocationOwners[2],
      expect.objectContaining({ maxAssetPortfolioBp: null }),
    );

    for (const value of [0, 10_001, 12.5, -1]) {
      await expect(setup.execute({ ...base, maxAssetPortfolioBp: value })).rejects.toThrow();
    }
  });

  it('SHOULD refuse invalid values, other owners AND archived families', async () => {
    await expect(setup.execute({ ...base, maxAssets: 4 })).rejects.toThrow();
    await expect(setup.execute({ ...base, minBlockCents: -1 })).rejects.toThrow();
    await expect(setup.execute({ ...base, ownerId: 'stranger' })).rejects.toThrow(
      ForbiddenException,
    );
    await expect(setup.execute({ ...base, ownerId: 'fam-archived' })).rejects.toThrow(
      UnprocessableEntityException,
    );
  });
});
