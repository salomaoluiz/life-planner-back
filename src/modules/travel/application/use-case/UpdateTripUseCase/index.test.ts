import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { tripFixture } from '@travel/domain/entity/mocks/trip.fixture';
import { TripTravelerKind } from '@travel/domain/enum';

import { bookingSpies, itinerarySpies, setup, spies } from './index.mocks';

const owners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { owner: OwnerType.FAMILY, ownerId: 'fam-1' },
  { archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-old' },
];
const base = {
  accessibleOwners: owners,
  id: 'trip-1',
  memberUserIds: ['user-1'],
  today: '2027-01-01',
};

beforeEach(() => {
  spies.findById.mockResolvedValue(tripFixture());
  spies.update.mockImplementation(async (_id, write) => tripFixture({ status: write.status }));
});

describe('UpdateTripUseCase', () => {
  it('SHOULD keep the stored fields AND the traveler ids when only the name changes', async () => {
    await setup.execute({ ...base, name: 'Renamed' });

    expect(spies.update).toHaveBeenCalledWith(
      'trip-1',
      expect.objectContaining({
        color: '#4F5BD5',
        endDate: '2027-04-26',
        name: 'Renamed',
        owner: 'USER',
        status: 'PLANNING',
        travelers: [
          { id: 'tr-1', kind: 'MEMBER', userId: 'user-1' },
          { id: 'tr-2', kind: 'GUEST', name: 'Guest One' },
        ],
      }),
      false,
      undefined,
    );
  });

  it('SHOULD flag a status change AND accept any transition, a cancel included', async () => {
    await setup.execute({ ...base, status: 'CANCELLED' as never });

    expect(spies.update).toHaveBeenCalledWith('trip-1', expect.anything(), true, undefined);

    await setup.execute({ ...base, status: 'PLANNING' as never });

    expect(spies.update).toHaveBeenLastCalledWith('trip-1', expect.anything(), false, undefined);
  });

  it('SHOULD replace the travelers keeping the id of the guest that stays', async () => {
    await setup.execute({
      ...base,
      travelers: [
        { kind: TripTravelerKind.GUEST, name: 'guest one' },
        { kind: TripTravelerKind.GUEST, name: 'Maria' },
      ],
    });

    expect(spies.update).toHaveBeenCalledWith(
      'trip-1',
      expect.objectContaining({
        travelers: [
          { id: 'tr-2', kind: TripTravelerKind.GUEST, name: 'guest one' },
          { id: undefined, kind: TripTravelerKind.GUEST, name: 'Maria' },
        ],
      }),
      false,
      undefined,
    );
  });

  it('SHOULD move a personal trip to a family the caller belongs to', async () => {
    await setup.execute({ ...base, ownerId: 'fam-1', ownerType: OwnerType.FAMILY });

    expect(spies.update).toHaveBeenCalledWith(
      'trip-1',
      expect.objectContaining({ owner: 'FAMILY', ownerId: 'fam-1' }),
      false,
      [],
    );
  });

  it('SHOULD pass the budget categories the family can use WHEN the trip moves', async () => {
    await setup.execute({
      ...base,
      keepBudgetCategoryIds: ['cat-1'],
      ownerId: 'fam-1',
      ownerType: OwnerType.FAMILY,
    });

    expect(spies.update).toHaveBeenLastCalledWith('trip-1', expect.anything(), false, ['cat-1']);
  });

  it('SHOULD accept the owner the trip already has AND refuse a move that is not personal to family', async () => {
    await setup.execute({ ...base, ownerId: 'user-1', ownerType: OwnerType.USER });
    expect(spies.update).toHaveBeenCalled();

    spies.findById.mockResolvedValue(tripFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-1' }));
    await expect(
      setup.execute({ ...base, ownerId: 'user-1', ownerType: OwnerType.USER }),
    ).rejects.toMatchObject({ response: { code: 'TRIP_OWNER_CHANGE_NOT_ALLOWED' }, status: 422 });
  });

  it('SHOULD answer 403 for a family the caller is not in AND 422 for an archived family', async () => {
    await expect(
      setup.execute({ ...base, ownerId: 'fam-x', ownerType: OwnerType.FAMILY }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      setup.execute({ ...base, ownerId: 'fam-old', ownerType: OwnerType.FAMILY }),
    ).rejects.toMatchObject({ status: 422 });
  });

  it('SHOULD answer 404 for an unreadable trip AND 422 when its family is archived', async () => {
    spies.findById.mockResolvedValueOnce(null);
    await expect(setup.execute(base)).rejects.toMatchObject({ status: 404 });

    spies.findById.mockResolvedValueOnce(
      tripFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-old' }),
    );
    await expect(setup.execute(base)).rejects.toMatchObject({ status: 422 });
    expect(spies.update).not.toHaveBeenCalled();
  });

  it('SHOULD validate the merged dates AND the sent values', async () => {
    await expect(setup.execute({ ...base, endDate: '2027-04-01' })).rejects.toMatchObject({
      response: { code: 'TRIP_DATES_INVALID' },
    });
    await expect(setup.execute({ ...base, status: 'IDEA' as never })).rejects.toMatchObject({
      response: { code: 'TRIP_STATUS_NOT_ALLOWED' },
    });
    await expect(setup.execute({ ...base, currency: 'BRL' })).rejects.toMatchObject({
      response: { code: 'CURRENCY_NOT_SUPPORTED' },
    });
    await expect(setup.execute({ ...base, currency: null })).resolves.toBeDefined();
  });

  it('SHOULD shift the itinerary by the delta when the length is kept (spec 150 FR 22)', async () => {
    await setup.execute({
      ...base,
      endDate: '2027-04-28',
      shiftItinerary: true,
      startDate: '2027-04-14',
    });

    expect(spies.update).toHaveBeenCalledWith(
      'trip-1',
      expect.objectContaining({ shiftItineraryDays: 2 }),
      false,
      undefined,
    );
  });

  it('SHOULD sync the booking items in the same lock WHEN the dates change AND not otherwise (spec 151 FR 17)', async () => {
    await setup.execute({ ...base, name: 'Renamed' });

    expect(bookingSpies.listByTrip).not.toHaveBeenCalled();

    await setup.execute({ ...base, endDate: '2027-04-28', startDate: '2027-04-14' });

    expect(itinerarySpies.withTripLock).toHaveBeenCalledTimes(1);
    expect(bookingSpies.listByTrip).toHaveBeenCalledWith('trip-1');
  });

  it('SHOULD refuse the shift when the length changed AND not shift without the flag', async () => {
    await expect(
      setup.execute({ ...base, endDate: '2027-04-20', shiftItinerary: true }),
    ).rejects.toMatchObject({ response: { code: 'ITINERARY_SHIFT_INVALID' } });

    await setup.execute({ ...base, endDate: '2027-04-28', startDate: '2027-04-14' });

    expect(spies.update.mock.calls[spies.update.mock.calls.length - 1][1]).not.toHaveProperty(
      'shiftItineraryDays',
    );
  });
});
