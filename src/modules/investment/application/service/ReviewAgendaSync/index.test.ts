import { Test } from '@nestjs/testing';

import {
  agendaFixture,
  reviewOwners,
  reviewRepositorySpies,
  reviewUnitSpies,
} from '@investment/domain/entity/mocks/review.fixture';

import { ReviewAgendaSync } from './index';

const unit = reviewUnitSpies();
const reviews = reviewRepositorySpies(unit);
const owner = reviewOwners[0] as (typeof reviewOwners)[number];
let sync: ReviewAgendaSync;

beforeEach(async () => {
  jest.resetAllMocks();
  reviews.withLock.mockImplementation(async (_access, work) => work(unit));

  const module = await Test.createTestingModule({
    providers: [ReviewAgendaSync, { provide: 'IReviewRepository', useValue: reviews }],
  }).compile();

  sync = module.get(ReviewAgendaSync);
});

describe('ReviewAgendaSync', () => {
  it('SHOULD do nothing while reviews are off', async () => {
    reviews.findSettings.mockResolvedValue(undefined);

    await sync.reconcile(owner, '2026-12-03');

    expect(reviews.withLock).not.toHaveBeenCalled();
  });

  it('SHOULD place an asset without a date in the largest gap AND drop inactive ones', async () => {
    reviews.findSettings.mockResolvedValue({ enabled: true, windowMonths: 6 });
    unit.agenda.mockResolvedValue([
      agendaFixture({ assetId: 'a', nextReviewOn: '2026-12-10' }),
      agendaFixture({ assetId: 'new', nextReviewOn: null }),
    ]);

    await sync.reconcile(owner, '2026-12-03');

    expect(unit.clearInactive).toHaveBeenCalledTimes(1);

    const [dates] = unit.setDates.mock.calls[0] as [{ assetId: string; nextReviewOn: string }[]];

    expect(dates).toHaveLength(1);
    expect(dates[0]).toMatchObject({ assetId: 'new', enteredAgendaOn: '2026-12-03' });
    expect(dates[0]?.nextReviewOn).not.toBe('2026-12-10');
  });

  it('SHOULD write nothing when every asset already has a date', async () => {
    reviews.findSettings.mockResolvedValue({ enabled: true, windowMonths: 6 });
    unit.agenda.mockResolvedValue([agendaFixture()]);

    await sync.reconcile(owner, '2026-12-03');

    expect(unit.setDates).not.toHaveBeenCalled();
  });
});
