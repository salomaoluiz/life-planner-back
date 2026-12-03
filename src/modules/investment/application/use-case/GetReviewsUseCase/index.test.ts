import { allocationRow } from '@investment/domain/entity/mocks/allocation.fixture';
import { operationFixture } from '@investment/domain/entity/mocks/investment.fixture';
import {
  agendaFixture,
  reviewFixture,
  reviewOwners,
} from '@investment/domain/entity/mocks/review.fixture';
import { InvestmentAssetClass, InvestmentOperationType } from '@investment/domain/enum';

import { incomeSpies, reviewSpies, setup, spies } from './index.mocks';

const input = { accessibleOwners: reviewOwners, ownerId: 'user-1', today: '2026-12-03' };
const row = allocationRow('ITSA4', InvestmentAssetClass.BR_STOCK, {
  id: 'asset-1',
  ownerId: 'user-1',
});

describe('GetReviewsUseCase', () => {
  it('SHOULD answer the disabled state without reading assets', async () => {
    reviewSpies.findSettings.mockResolvedValue(undefined);

    const result = await setup.execute(input);

    expect(result.settings).toEqual({ enabled: false, ownerId: 'user-1', windowMonths: 6 });
    expect(result.featured).toBeNull();
    expect(spies.findAssetsByOwners).not.toHaveBeenCalled();
  });

  it('SHOULD feature the asset reviewed longest ago with what changed since its last review', async () => {
    reviewSpies.findSettings.mockResolvedValue({ enabled: true, windowMonths: 6 });
    reviewSpies.findAgenda.mockResolvedValue([
      agendaFixture({
        assetId: 'asset-1',
        lastReviewedOn: '2026-06-01',
        nextReviewOn: '2026-11-30',
      }),
      agendaFixture({
        assetId: 'asset-2',
        lastReviewedOn: '2026-09-01',
        nextReviewOn: '2026-12-20',
      }),
    ]);
    spies.findAssetsByOwners.mockResolvedValue([
      {
        ...row,
        operations: [
          operationFixture({
            assetId: 'asset-1',
            date: '2026-08-10',
            type: InvestmentOperationType.BUY,
          }),
        ],
      },
    ]);
    reviewSpies.findLastReview.mockResolvedValue(reviewFixture());
    incomeSpies.findIncomes.mockResolvedValue([{ netAmount: 4120 }, { netAmount: 80 }]);

    const result = await setup.execute(input);

    expect(result.featured).toMatchObject({
      asset: { id: 'asset-1' },
      daysUntilDue: -3,
      now: { currentValueCents: 526_500, portfolioBp: 10_000 },
      sinceLastReview: { incomesReceivedCents: 4200, operations: { BUY: 1 } },
    });
    expect(result.counts).toEqual({ dueToday: 0, neverReviewed: 0, overdue: 1, total: 2 });
    expect(result.queue.overdue.map((item) => item.assetId)).toEqual(['asset-1']);
    expect(result.queue.upcoming.map((item) => item.assetId)).toEqual(['asset-2']);
    expect(result.capacityPerDay).toBe(1);
    expect(incomeSpies.findIncomes).toHaveBeenCalledWith(
      expect.objectContaining({ assetId: 'asset-1', from: '2026-06-01', status: 'RECEIVED' }),
    );
  });

  it('SHOULD leave "since the last review" empty for a never reviewed asset AND return no featured without assets', async () => {
    reviewSpies.findSettings.mockResolvedValue({ enabled: true, windowMonths: 6 });
    spies.findAssetsByOwners.mockResolvedValue([row]);
    reviewSpies.findAgenda.mockResolvedValue([agendaFixture({ assetId: 'asset-1' })]);
    reviewSpies.findLastReview.mockResolvedValue(undefined);

    const result = await setup.execute(input);

    expect(result.featured).toMatchObject({ lastReview: null, sinceLastReview: null });

    reviewSpies.findAgenda.mockResolvedValue([]);
    spies.findAssetsByOwners.mockResolvedValue([]);

    expect((await setup.execute(input)).featured).toBeNull();
  });

  it('SHOULD answer 403 for an owner the caller cannot read', async () => {
    await expect(setup.execute({ ...input, ownerId: 'other' })).rejects.toMatchObject({
      status: 403,
    });
  });
});
