import { settlementFixture } from '@travel/domain/entity/mocks/settlement.fixture';
import { tripFixture } from '@travel/domain/entity/mocks/trip.fixture';
import { SETTLEMENTS_PAGE } from '@travel/domain/enum';

import { owners, settlementSpies, setup, spies } from './index.mocks';

describe('execute', () => {
  it('SHOULD answer one page AND a cursor when more rows exist', async () => {
    settlementSpies.list.mockResolvedValue(
      Array.from({ length: SETTLEMENTS_PAGE + 1 }, (_, index) =>
        settlementFixture({ id: `s-${index}` }),
      ),
    );

    const result = await setup.execute({ accessibleOwners: owners, tripId: 'trip-1' });

    expect(result.items).toHaveLength(SETTLEMENTS_PAGE);
    expect(result.nextCursor).toBe(`2027-03-22|s-${SETTLEMENTS_PAGE - 1}`);
    expect(settlementSpies.list).toHaveBeenCalledWith('trip-1', {
      cursor: undefined,
      limit: SETTLEMENTS_PAGE + 1,
      travelerId: undefined,
    });
  });

  it('SHOULD answer no cursor on the last page AND forward the traveler filter', async () => {
    settlementSpies.list.mockResolvedValue([settlementFixture()]);

    const result = await setup.execute({
      accessibleOwners: owners,
      cursor: '2027-03-22|x',
      travelerId: 'tr-2',
      tripId: 'trip-1',
    });

    expect(result.nextCursor).toBeNull();
    expect(settlementSpies.list).toHaveBeenCalledWith('trip-1', {
      cursor: '2027-03-22|x',
      limit: SETTLEMENTS_PAGE + 1,
      travelerId: 'tr-2',
    });
  });
  it('SHOULD refuse an idea with 422 TRIP_IS_IDEA (spec 164 FR 22)', async () => {
    spies.findById.mockResolvedValue(
      tripFixture({ endDate: undefined, startDate: undefined, status: 'IDEA' as never }),
    );

    await expect(
      setup.execute({ accessibleOwners: owners, tripId: 'trip-1' }),
    ).rejects.toMatchObject({
      response: { code: 'TRIP_IS_IDEA' },
      status: 422,
    });
    expect(settlementSpies.list).not.toHaveBeenCalled();
  });
});
