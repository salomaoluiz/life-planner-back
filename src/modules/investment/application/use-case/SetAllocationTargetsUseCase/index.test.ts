import { ForbiddenException, UnprocessableEntityException } from '@nestjs/common';

import { allocationOwners } from '@investment/domain/entity/mocks/allocation.fixture';
import { InvestmentAssetClass } from '@investment/domain/enum';

import { setup, spies } from './index.mocks';

const base = { accessibleOwners: allocationOwners, ownerId: 'user-1' };
function targets(...bps: number[]) {
  return [
    InvestmentAssetClass.BR_STOCK,
    InvestmentAssetClass.BR_REIT,
    InvestmentAssetClass.FOREIGN_STOCK,
    InvestmentAssetClass.FIXED_INCOME,
  ]
    .slice(0, bps.length)
    .map((assetClass, index) => ({ assetClass, targetBp: bps[index] as number }));
}

describe('SetAllocationTargetsUseCase', () => {
  it('SHOULD save targets that add up to 100%', async () => {
    await setup.execute({ ...base, targets: targets(3500, 3000, 2000, 1500) });

    expect(spies.replaceTargets).toHaveBeenCalledWith(
      allocationOwners[0],
      targets(3500, 3000, 2000, 1500),
    );
  });

  it('SHOULD answer 422 TARGETS_SUM_INVALID with the sum WHEN it is 95%', async () => {
    const error = await setup
      .execute({ ...base, targets: targets(3500, 3000, 2000, 1000) })
      .catch((caught: UnprocessableEntityException) => caught);

    expect(error).toBeInstanceOf(UnprocessableEntityException);
    expect((error as UnprocessableEntityException).getResponse()).toMatchObject({
      code: 'TARGETS_SUM_INVALID',
      details: { sumBp: 9500 },
    });
    expect(spies.replaceTargets).not.toHaveBeenCalled();
  });

  it('SHOULD clear the targets with an empty list', async () => {
    await setup.execute({ ...base, targets: [] });

    expect(spies.replaceTargets).toHaveBeenCalledWith(allocationOwners[0], []);
  });

  it('SHOULD refuse duplicates, out of range values, other owners AND archived families', async () => {
    await expect(
      setup.execute({ ...base, targets: [...targets(5000), ...targets(5000)] }),
    ).rejects.toThrow();
    await expect(setup.execute({ ...base, targets: targets(0, 10_000) })).rejects.toThrow();
    await expect(
      setup.execute({ ...base, ownerId: 'stranger', targets: targets(10_000) }),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      setup.execute({ ...base, ownerId: 'fam-archived', targets: targets(10_000) }),
    ).rejects.toThrow(UnprocessableEntityException);
  });
});
