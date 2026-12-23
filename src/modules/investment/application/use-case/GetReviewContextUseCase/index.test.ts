import { NotFoundException } from '@nestjs/common';

import {
  allocationContext,
  allocationOwners,
  allocationRow,
} from '@investment/domain/entity/mocks/allocation.fixture';
import { InvestmentAssetClass, InvestmentAssetStatus } from '@investment/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import {
  allocationSpies,
  historySpies,
  incomeSpies,
  quoteSpies,
  setup,
  spies,
} from './index.mocks';

const stock = InvestmentAssetClass.BR_STOCK;
const mine = allocationRow('ITSA4', stock, { id: 'asset-1', ownerId: 'user-1' });
const peer = allocationRow('BBAS3', stock, { id: 'asset-2', ownerId: 'user-1' });
const strangerFamily = allocationRow('WEGE3', stock, {
  id: 'asset-3',
  owner: OwnerType.FAMILY,
  ownerId: 'fam',
});
const input = { accessibleOwners: allocationOwners, id: 'asset-1', today: '2026-12-22' };

beforeEach(() => {
  spies.findAssetsByOwners.mockResolvedValue([mine, peer, strangerFamily]);
  quoteSpies.load.mockResolvedValue(allocationContext(['ITSA4', 'BBAS3', 'WEGE3']));
  allocationSpies.findTargets.mockResolvedValue([]);
  allocationSpies.findSettings.mockResolvedValue({
    maxAssetPortfolioBp: 6000,
    maxAssets: 2,
    minBlockCents: 0,
  });
  incomeSpies.sumReceivedByAsset.mockResolvedValue([{ currency: 'BRL', netAmount: 1000 }]);
  historySpies.findHistoryBatch.mockResolvedValue([]);
});

describe('GetReviewContextUseCase', () => {
  it('SHOULD load the owner assets once AND use only the rows of the asset owner', async () => {
    const result = await setup.execute(input);

    expect(spies.findAssetsByOwners).toHaveBeenCalledTimes(1);
    expect(spies.findAssetsByOwners).toHaveBeenCalledWith(
      allocationOwners,
      InvestmentAssetStatus.ACTIVE,
    );
    expect(quoteSpies.load).toHaveBeenCalledWith([mine, peer]);
    expect(allocationSpies.findTargets).toHaveBeenCalledWith({
      owner: OwnerType.USER,
      ownerId: 'user-1',
    });
    expect(result.concentration.portfolioBp).toBe(5000);
    expect(result.concentration.maxPortfolioBp).toBe(6000);
    expect(result.concentration.portfolioRoomCents).toBe(21_060);
  });

  it('SHOULD read 12 months of incomes AND the close of the day 365 days back for a listed asset', async () => {
    await setup.execute(input);

    expect(incomeSpies.sumReceivedByAsset).toHaveBeenCalledWith(
      'asset-1',
      '2025-12-23',
      '2026-12-22',
    );
    expect(historySpies.findHistoryBatch).toHaveBeenCalledWith(
      [{ market: 'B3', ticker: 'ITSA4' }],
      '2025-12-22',
      '2025-12-22',
    );
  });

  it('SHOULD skip the income and history reads for a private asset', async () => {
    const privateAsset = allocationRow('PRV1', InvestmentAssetClass.PRIVATE, {
      id: 'asset-4',
      ownerId: 'user-1',
    });

    spies.findAssetsByOwners.mockResolvedValue([privateAsset]);
    quoteSpies.load.mockResolvedValue(allocationContext([]));

    const result = await setup.execute({ ...input, id: 'asset-4' });

    expect(incomeSpies.sumReceivedByAsset).not.toHaveBeenCalled();
    expect(historySpies.findHistoryBatch).not.toHaveBeenCalled();
    expect(result.price.incomes12mCents).toBeNull();
  });

  it('SHOULD answer 404 for an asset that is not readable or not active', async () => {
    await expect(setup.execute({ ...input, id: 'unknown' })).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(setup.execute({ ...input, id: 'not-a-uuid-but-ok' })).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(quoteSpies.load).not.toHaveBeenCalled();
  });

  it('SHOULD never call an external source (only repositories and stored quotes)', async () => {
    await setup.execute(input);

    expect(spies.findAssetsByOwners).toHaveBeenCalled();
    expect(quoteSpies.validate).not.toHaveBeenCalled();
  });
});
