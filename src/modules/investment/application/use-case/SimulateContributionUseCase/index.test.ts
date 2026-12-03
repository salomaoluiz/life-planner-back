import { ForbiddenException } from '@nestjs/common';

import { QuoteContext, quoteKey } from '@investment/application/service/QuoteContext';
import {
  allocationContext,
  allocationOwners,
  allocationRow,
} from '@investment/domain/entity/mocks/allocation.fixture';
import { quoteFixture } from '@investment/domain/entity/mocks/investment.fixture';
import { InvestmentAssetClass } from '@investment/domain/enum';
import { QuoteMarket } from '@investment/domain/enum/QuoteMarket';

import { allocationSpies, quoteSpies, setup, spies } from './index.mocks';

const input = { accessibleOwners: allocationOwners, amountCents: 1_000_000, ownerId: 'user-1' };

describe('SimulateContributionUseCase', () => {
  it('SHOULD recommend the asset furthest below its ideal AND carry its price', async () => {
    spies.findAssetsByOwners.mockResolvedValue([
      allocationRow('XPLG11', InvestmentAssetClass.BR_REIT, { score: 90 }),
      allocationRow('KNRI11', InvestmentAssetClass.BR_REIT, { score: 0 }),
    ]);
    allocationSpies.findTargets.mockResolvedValue([
      { assetClass: InvestmentAssetClass.BR_REIT, targetBp: 10_000 },
    ]);
    allocationSpies.findSettings.mockResolvedValue(undefined);
    quoteSpies.load.mockResolvedValue(allocationContext(['XPLG11', 'KNRI11']));

    const result = await setup.execute(input);

    expect(result.blocks).toHaveLength(1);
    expect(result.blocks[0]).toMatchObject({
      amountCents: 1_000_000,
      kind: 'ASSET',
      ticker: 'XPLG11',
      unitPrice: { currency: 'BRL', value: '10.53000000' },
    });
    expect(result.amountCents).toBe(1_000_000);
    expect(result.notices).toEqual([]);
  });

  it('SHOULD use the amount typed over the stored settings', async () => {
    spies.findAssetsByOwners.mockResolvedValue([
      allocationRow('XPLG11', InvestmentAssetClass.BR_REIT),
    ]);
    allocationSpies.findTargets.mockResolvedValue([
      { assetClass: InvestmentAssetClass.BR_REIT, targetBp: 10_000 },
    ]);
    allocationSpies.findSettings.mockResolvedValue({ maxAssets: 1, minBlockCents: 99_999_999 });
    quoteSpies.load.mockResolvedValue(allocationContext(['XPLG11']));

    const result = await setup.execute({ ...input, amountCents: 30_000, minBlockCents: 0 });

    expect(result.blocks).toHaveLength(1);
    expect(result.blocks[0]?.amountCents).toBe(30_000);
  });

  it('SHOULD give amountUsd and the rate for a USD asset AND ignore it without a rate', async () => {
    const usd = allocationRow('QQQ', InvestmentAssetClass.FOREIGN_STOCK, {
      currency: 'USD',
    });
    const withFx: QuoteContext = {
      ...allocationContext([]),
      fx: { quotedAt: new Date('2026-11-04T12:00:00Z'), rate: '5.00000000' } as never,
      quotes: new Map([
        [
          quoteKey('US', 'QQQ'),
          quoteFixture({ currency: 'USD', market: QuoteMarket.US, ticker: 'QQQ' }),
        ],
      ]),
    };
    spies.findAssetsByOwners.mockResolvedValue([usd]);
    allocationSpies.findTargets.mockResolvedValue([
      { assetClass: InvestmentAssetClass.FOREIGN_STOCK, targetBp: 10_000 },
    ]);
    allocationSpies.findSettings.mockResolvedValue(undefined);
    quoteSpies.load.mockResolvedValueOnce(withFx);

    const result = await setup.execute(input);

    expect(result.blocks[0]).toMatchObject({ amountUsd: '2000.00', fxRate: '5.00000000' });

    quoteSpies.load.mockResolvedValueOnce(allocationContext([]));

    expect((await setup.execute(input)).blocks).toEqual([]);
  });

  it('SHOULD answer NO_ELIGIBLE_TARGET without targets, 403 for strangers AND 400 for a bad amount', async () => {
    spies.findAssetsByOwners.mockResolvedValue([]);
    allocationSpies.findTargets.mockResolvedValue([]);
    allocationSpies.findSettings.mockResolvedValue(undefined);
    quoteSpies.load.mockResolvedValue(allocationContext([]));

    expect((await setup.execute(input)).notices).toEqual([{ code: 'NO_ELIGIBLE_TARGET' }]);
    await expect(setup.execute({ ...input, ownerId: 'stranger' })).rejects.toThrow(
      ForbiddenException,
    );
    await expect(setup.execute({ ...input, amountCents: 0 })).rejects.toThrow();
    await expect(setup.execute({ ...input, amountCents: 1_000_000_001 })).rejects.toThrow();
  });
});
