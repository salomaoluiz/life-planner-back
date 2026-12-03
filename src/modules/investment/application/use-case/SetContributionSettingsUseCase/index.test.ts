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
    spies.upsertSettings.mockResolvedValue({ maxAssets: 3, minBlockCents: 70_000 });

    expect(await setup.execute(base)).toEqual({ maxAssets: 3, minBlockCents: 70_000 });
    expect(spies.upsertSettings).toHaveBeenCalledWith(allocationOwners[2], {
      maxAssets: 3,
      minBlockCents: 70_000,
    });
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
