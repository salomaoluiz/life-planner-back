import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { tripFixture } from '@travel/domain/entity/mocks/trip.fixture';

import { setup, spies } from './index.mocks';

const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];

describe('AssertTripLinkableUseCase (spec 144 rule 8)', () => {
  it('SHOULD return the trip the caller reads, in any status', async () => {
    const trip = tripFixture({ status: 'CANCELLED' as never });
    spies.findById.mockResolvedValue(trip);

    await expect(setup.execute({ accessibleOwners: owners, id: 'trip-1' })).resolves.toBe(trip);
  });

  it('SHOULD answer 404 TRIP_NOT_FOUND for a missing trip AND for one the caller cannot read', async () => {
    spies.findById.mockResolvedValue(null);

    await expect(setup.execute({ accessibleOwners: owners, id: 'x' })).rejects.toMatchObject({
      response: { code: 'TRIP_NOT_FOUND' },
      status: 404,
    });

    spies.findById.mockResolvedValue(tripFixture({ ownerId: 'user-9' }));

    await expect(setup.execute({ accessibleOwners: owners, id: 'x' })).rejects.toMatchObject({
      status: 404,
    });
  });

  it('SHOULD refuse a write on an archived family with 422', async () => {
    spies.findById.mockResolvedValue(tripFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-1' }));

    await expect(
      setup.execute({
        accessibleOwners: [{ archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-1' }],
        id: 'trip-1',
        write: true,
      }),
    ).rejects.toMatchObject({ status: 422 });
    await expect(
      setup.execute({
        accessibleOwners: [{ archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-1' }],
        id: 'trip-1',
      }),
    ).resolves.toBeDefined();
  });
  it('SHOULD refuse an idea with 422 TRIP_IS_IDEA (spec 164 FR 23)', async () => {
    spies.findById.mockResolvedValue(
      tripFixture({ endDate: undefined, startDate: undefined, status: 'IDEA' as never }),
    );

    await expect(
      setup.execute({ accessibleOwners: owners, id: 'trip-1', write: true }),
    ).rejects.toMatchObject({
      response: { code: 'TRIP_IS_IDEA' },
      status: 422,
    });
  });
});
