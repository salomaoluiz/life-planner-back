import { assetFixture } from '@investment/domain/entity/mocks/investment.fixture';
import { agendaFixture, reviewOwners } from '@investment/domain/entity/mocks/review.fixture';

import { setup, spies, unit } from './index.mocks';

const asset = assetFixture({ id: 'asset-1', ownerId: 'user-1' });
const input = {
  accessibleOwners: reviewOwners,
  id: 'asset-1',
  now: new Date('2026-12-03T15:05:00Z'),
  today: '2026-12-03',
};
const postponed = agendaFixture({
  assetId: 'asset-1',
  nextReviewOn: '2026-12-11',
  postponedAt: new Date('2026-12-03T15:00:00Z'),
  postponedFromOn: '2026-11-30',
});

beforeEach(() => {
  spies.findAssetById.mockResolvedValue({ ...asset, operations: [], valuations: [] });
});

describe('UndoPostponeReviewUseCase', () => {
  it('SHOULD restore the previous date within 10 minutes AND clear the undo columns', async () => {
    unit.agenda.mockResolvedValue([postponed]);

    await expect(setup.execute(input)).resolves.toEqual({ nextReviewOn: '2026-11-30' });
    expect(unit.setDates).toHaveBeenCalledWith([
      { assetId: 'asset-1', nextReviewOn: '2026-11-30', postponedAt: null, postponedFromOn: null },
    ]);
  });

  it('SHOULD answer 409 after 10 minutes OR when nothing is postponed', async () => {
    unit.agenda.mockResolvedValue([postponed]);
    await expect(
      setup.execute({ ...input, now: new Date('2026-12-03T15:10:01Z') }),
    ).rejects.toMatchObject({ status: 409 });

    unit.agenda.mockResolvedValue([agendaFixture({ assetId: 'asset-1' })]);
    await expect(setup.execute(input)).rejects.toMatchObject({ status: 409 });
  });

  it('SHOULD answer 404 for an unknown asset', async () => {
    spies.findAssetById.mockResolvedValue(undefined);

    await expect(setup.execute(input)).rejects.toMatchObject({ status: 404 });
  });
});
