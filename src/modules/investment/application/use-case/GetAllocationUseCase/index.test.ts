import { ForbiddenException } from '@nestjs/common';

import {
  allocationContext,
  allocationOwners,
  allocationRow,
} from '@investment/domain/entity/mocks/allocation.fixture';
import { InvestmentAssetClass } from '@investment/domain/enum';

import { allocationSpies, quoteSpies, setup, spies } from './index.mocks';

const input = { accessibleOwners: allocationOwners, ownerId: 'user-1' };

describe('GetAllocationUseCase', () => {
  it('SHOULD give classes, asset weights, default settings AND the quote age', async () => {
    const reit = allocationRow('XPLG11', InvestmentAssetClass.BR_REIT, { score: 90 });
    const stock = allocationRow('ITSA4', InvestmentAssetClass.BR_STOCK);
    spies.findAssetsByOwners.mockResolvedValue([reit, stock]);
    allocationSpies.findTargets.mockResolvedValue([
      { assetClass: InvestmentAssetClass.BR_REIT, maxAssetInClassBp: 2500, targetBp: 5000 },
    ]);
    allocationSpies.findSettings.mockResolvedValue(undefined);
    quoteSpies.load.mockResolvedValue(allocationContext(['XPLG11', 'ITSA4']));

    const result = await setup.execute(input);

    expect(result.ownerId).toBe('user-1');
    expect(result.referenceTotalCents).toBe(105_300);
    expect(result.outsideCents).toBe(105_300);
    expect(result.settings).toEqual({
      maxAssetPortfolioBp: null,
      maxAssets: 2,
      minBlockCents: 50_000,
    });
    expect(result.classes[1]).toMatchObject({
      currentBp: 10_000,
      maxAssetInClassBp: 2500,
      status: 'ABOVE',
      targetBp: 5000,
    });
    expect(result.classes[0]).toMatchObject({ maxAssetInClassBp: null, status: 'NO_TARGET' });
    expect(result.assets.find((item) => item.ticker === 'XPLG11')?.effectiveScore).toBe(90);
    expect(result.quotes.stale).toBe(false);
    expect(spies.findAssetsByOwners).toHaveBeenCalledWith([allocationOwners[0]], 'ACTIVE');
  });

  it('SHOULD answer 403 for an owner the caller cannot reach', async () => {
    await expect(setup.execute({ ...input, ownerId: 'stranger' })).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('SHOULD skip closed positions AND work with no assets', async () => {
    spies.findAssetsByOwners.mockResolvedValue([
      allocationRow('ITSA4', InvestmentAssetClass.BR_STOCK, { operations: [] }),
    ]);
    allocationSpies.findTargets.mockResolvedValue([]);
    allocationSpies.findSettings.mockResolvedValue({
      maxAssetPortfolioBp: 800,
      maxAssets: 3,
      minBlockCents: 0,
    });
    quoteSpies.load.mockResolvedValue(allocationContext([]));

    const result = await setup.execute(input);

    expect(result.assets).toEqual([]);
    expect(result.settings).toEqual({ maxAssetPortfolioBp: 800, maxAssets: 3, minBlockCents: 0 });
  });
});
