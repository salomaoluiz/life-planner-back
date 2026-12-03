import { allocationRow } from '@investment/domain/entity/mocks/allocation.fixture';
import {
  agendaFixture,
  reviewFixture,
  reviewOwners,
} from '@investment/domain/entity/mocks/review.fixture';
import { InvestmentAssetClass, InvestmentAssetStatus } from '@investment/domain/enum';

import { reviewSpies, setup, spies, unit } from './index.mocks';

const row = allocationRow('ITSA4', InvestmentAssetClass.BR_STOCK, {
  id: 'asset-1',
  ownerId: 'user-1',
});
const detail = { ...row, operations: [], valuations: [] };
const input = {
  accessibleOwners: reviewOwners,
  id: 'asset-1',
  reviewerId: 'user-1',
  reviewerName: 'Test User',
  today: '2026-12-03',
};

beforeEach(() => {
  spies.findAssetById.mockResolvedValue(detail);
  spies.findAssetsByOwners.mockResolvedValue([row]);
  reviewSpies.findSettings.mockResolvedValue({ enabled: true, windowMonths: 6 });
  unit.agenda.mockResolvedValue([
    agendaFixture({ assetId: 'asset-1', nextReviewOn: '2026-11-30' }),
    agendaFixture({ assetId: 'other', nextReviewOn: '2027-05-20' }),
  ]);
  unit.insertReview.mockImplementation(async (review) =>
    reviewFixture({ assetId: review.assetId, note: review.note, snapshot: review.snapshot }),
  );
});

describe('MarkAssetReviewedUseCase', () => {
  it('SHOULD store the snapshot and draw the next date near the end of the window, never after it', async () => {
    const result = await setup.execute({ ...input, note: '  Still fine.  ' });

    expect(unit.insertReview).toHaveBeenCalledWith(
      expect.objectContaining({
        byName: 'Test User',
        note: 'Still fine.',
        reviewedOn: '2026-12-03',
        snapshot: expect.objectContaining({ currentValueCents: 105_300, portfolioBp: 10_000 }),
      }),
    );
    expect(result.nextReviewOn > '2027-05-01').toBe(true);
    expect(result.nextReviewOn <= '2027-06-03').toBe(true);
    expect(result.nextReviewOn).not.toBe('2027-05-20');
    expect(unit.setDates).toHaveBeenCalledWith([
      expect.objectContaining({ assetId: 'asset-1', postponedFromOn: null }),
    ]);
    expect(unit.setScore).not.toHaveBeenCalled();
  });

  it('SHOULD change the asset score in the same transaction AND keep it in the snapshot', async () => {
    await setup.execute({ ...input, score: 80 });

    expect(unit.setScore).toHaveBeenCalledWith('asset-1', 80);
    expect(unit.insertReview).toHaveBeenCalledWith(
      expect.objectContaining({ snapshot: expect.objectContaining({ score: 80 }) }),
    );
  });

  it('SHOULD save an empty note as null', async () => {
    await setup.execute({ ...input, note: '   ' });

    expect(unit.insertReview).toHaveBeenCalledWith(expect.objectContaining({ note: null }));
  });

  it('SHOULD refuse a missing asset, a note over 1000 characters AND a score out of range', async () => {
    spies.findAssetById.mockResolvedValueOnce(undefined);
    await expect(setup.execute(input)).rejects.toMatchObject({ status: 404 });
    await expect(setup.execute({ ...input, note: 'x'.repeat(1001) })).rejects.toMatchObject({
      response: { code: 'NOTES_TOO_LONG' },
      status: 422,
    });
    await expect(setup.execute({ ...input, score: 101 })).rejects.toThrow();
  });

  it('SHOULD answer 422 when reviews are off, the asset is archived or is not in the agenda', async () => {
    reviewSpies.findSettings.mockResolvedValueOnce({ enabled: false, windowMonths: 6 });
    await expect(setup.execute(input)).rejects.toMatchObject({
      response: { code: 'REVIEW_NOT_ENABLED' },
    });

    spies.findAssetById.mockResolvedValueOnce({
      ...detail,
      status: InvestmentAssetStatus.ARCHIVED,
    });
    await expect(setup.execute(input)).rejects.toMatchObject({
      response: { code: 'ASSET_NOT_ACTIVE' },
    });

    unit.agenda.mockResolvedValueOnce([agendaFixture({ assetId: 'asset-1', nextReviewOn: null })]);
    await expect(setup.execute(input)).rejects.toMatchObject({ status: 422 });
  });

  it('SHOULD refuse an archived family AND an asset the caller cannot reach', async () => {
    spies.findAssetById.mockResolvedValueOnce({
      ...detail,
      owner: 'FAMILY',
      ownerId: 'fam-archived',
    });
    await expect(setup.execute(input)).rejects.toMatchObject({ status: 422 });

    spies.findAssetById.mockResolvedValueOnce({ ...detail, ownerId: 'someone-else' });
    await expect(setup.execute(input)).rejects.toMatchObject({ status: 404 });
  });
});
