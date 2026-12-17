import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { tripFixture } from '@travel/domain/entity/mocks/trip.fixture';
import { TripEstimateMode, TripStatus, TripTravelerKind } from '@travel/domain/enum';

import { bookingSpies, ideaBlockersSpies, itinerarySpies, setup, spies } from './index.mocks';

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

const idea = tripFixture({
  durationDays: 10,
  endDate: undefined,
  estimateAmount: 900_000,
  estimateMode: TripEstimateMode.PER_PERSON,
  notes: 'Cherry blossom',
  startDate: undefined,
  status: TripStatus.IDEA,
  whenMonth: 4,
  whenYear: 2028,
});

beforeEach(() => {
  spies.findById.mockResolvedValue(tripFixture());
  spies.update.mockImplementation(async (_id, write) =>
    tripFixture({
      durationDays: write.durationDays,
      endDate: write.endDate ?? undefined,
      estimateAmount: write.estimateAmount,
      estimateMode: write.estimateMode,
      notes: write.notes,
      startDate: write.startDate ?? undefined,
      status: write.status,
      whenMonth: write.whenMonth,
      whenYear: write.whenYear,
    }),
  );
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
    await expect(setup.execute({ ...base, currency: 'BRL' })).rejects.toMatchObject({
      response: { code: 'CURRENCY_NOT_SUPPORTED' },
    });
    await expect(setup.execute({ ...base, currency: null })).resolves.toBeDefined();
    await expect(setup.execute({ ...base, whenYear: 2028 })).rejects.toMatchObject({
      response: { code: 'TRIP_IDEA_FIELDS_NOT_ALLOWED' },
    });
  });

  describe('idea rules (spec 164)', () => {
    it('SHOULD keep the stored when, duration, estimate AND note while editing an idea', async () => {
      spies.findById.mockResolvedValue(idea);

      const view = await setup.execute({ ...base, name: 'Japan' });

      expect(spies.update).toHaveBeenCalledWith(
        'trip-1',
        expect.objectContaining({
          durationDays: 10,
          endDate: null,
          estimateAmount: 900_000,
          estimateMode: 'PER_PERSON',
          name: 'Japan',
          notes: 'Cherry blossom',
          startDate: null,
          status: 'IDEA',
          whenMonth: 4,
          whenYear: 2028,
        }),
        false,
        undefined,
      );
      expect(view.idea).toEqual({
        durationDays: 10,
        placeCount: 0,
        whenMonth: 4,
        whenYear: 2028,
      });
      expect(ideaBlockersSpies.execute).not.toHaveBeenCalled();
    });

    it('SHOULD validate the idea fields with the exact 422 codes', async () => {
      spies.findById.mockResolvedValue(idea);

      await expect(setup.execute({ ...base, whenMonth: 4 })).resolves.toBeDefined();
      await expect(setup.execute({ ...base, whenYear: null })).rejects.toMatchObject({
        response: { code: 'TRIP_IDEA_WHEN_INVALID' },
      });
      await expect(setup.execute({ ...base, durationDays: 400 })).rejects.toMatchObject({
        response: { code: 'TRIP_IDEA_DURATION_INVALID' },
      });
      await expect(
        setup.execute({ ...base, estimate: { amount: 0, mode: 'TOTAL' } }),
      ).rejects.toMatchObject({ response: { code: 'TRIP_ESTIMATE_INVALID' } });
      await expect(setup.execute({ ...base, notes: 'x'.repeat(1001) })).rejects.toMatchObject({
        response: { code: 'TRIP_NOTES_TOO_LONG' },
      });
      await expect(setup.execute({ ...base, startDate: '2028-04-01' })).rejects.toMatchObject({
        response: { code: 'TRIP_IDEA_DATES_NOT_ALLOWED' },
      });
      await expect(setup.execute({ ...base, status: TripStatus.CANCELLED })).rejects.toMatchObject({
        response: { code: 'TRIP_STATUS_NOT_ALLOWED' },
      });
    });

    it('SHOULD accept estimate and note in every status, null clearing the estimate and empty notes', async () => {
      await setup.execute({
        ...base,
        estimate: { amount: 500_000, mode: 'TOTAL' },
        notes: '  ',
      });

      expect(spies.update).toHaveBeenCalledWith(
        'trip-1',
        expect.objectContaining({ estimateAmount: 500_000, estimateMode: 'TOTAL', notes: null }),
        false,
        undefined,
      );

      spies.update.mockClear();
      await setup.execute({ ...base, estimate: null });

      expect(spies.update).toHaveBeenCalledWith(
        'trip-1',
        expect.objectContaining({ estimateAmount: null, estimateMode: null }),
        false,
        undefined,
      );
    });

    it('SHOULD plan an idea keeping its when, duration, estimate AND note', async () => {
      spies.findById.mockResolvedValue(idea);

      const view = await setup.execute({
        ...base,
        endDate: '2028-04-10',
        startDate: '2028-04-01',
        status: TripStatus.PLANNING,
      });

      expect(spies.update).toHaveBeenCalledWith(
        'trip-1',
        expect.objectContaining({
          durationDays: 10,
          endDate: '2028-04-10',
          estimateAmount: 900_000,
          notes: 'Cherry blossom',
          startDate: '2028-04-01',
          status: 'PLANNING',
          whenMonth: 4,
          whenYear: 2028,
        }),
        true,
        undefined,
      );
      expect(view.idea).toBeUndefined();
      expect(view.estimate).toMatchObject({ mode: 'PER_PERSON', total: 1_800_000 });
    });

    it('SHOULD refuse planning an idea without dates AND refuse when/duration after planning', async () => {
      spies.findById.mockResolvedValue(idea);

      await expect(
        setup.execute({ ...base, startDate: '2028-04-01', status: TripStatus.PLANNING }),
      ).rejects.toMatchObject({ response: { code: 'TRIP_DATES_REQUIRED' } });
      await expect(setup.execute({ ...base, status: TripStatus.CANCELLED })).rejects.toMatchObject({
        response: { code: 'TRIP_STATUS_NOT_ALLOWED' },
      });

      spies.findById.mockResolvedValue(tripFixture());
      await expect(setup.execute({ ...base, whenYear: 2028 })).rejects.toMatchObject({
        response: { code: 'TRIP_IDEA_FIELDS_NOT_ALLOWED' },
      });
    });

    it('SHOULD go back to an idea from PLANNING or CANCELLED, checking blockers inside the trip lock', async () => {
      spies.findById.mockResolvedValue(
        tripFixture({ estimateAmount: 900_000, estimateMode: TripEstimateMode.TOTAL }),
      );
      spies.countPlaces.mockResolvedValue({ 'trip-1': 4 });
      const calls: string[] = [];
      itinerarySpies.withTripLock.mockImplementation(
        async (_id: string, work: () => Promise<unknown>) => {
          calls.push('lock');
          return work();
        },
      );
      ideaBlockersSpies.execute.mockImplementation(async () => {
        calls.push('blockers');
        return { blockers: [], total: 0 };
      });

      const view = await setup.execute({
        ...base,
        countExpenseRows: async () => {
          calls.push('expenses');
          return 0;
        },
        status: TripStatus.IDEA,
      });

      expect(calls).toEqual(['lock', 'expenses', 'blockers']);
      expect(ideaBlockersSpies.execute).toHaveBeenCalledWith({ expenses: 0, tripId: 'trip-1' });
      expect(spies.update).toHaveBeenCalledWith(
        'trip-1',
        expect.objectContaining({ endDate: null, startDate: null, status: 'IDEA' }),
        true,
        undefined,
      );
      expect(view.idea).toEqual({
        durationDays: null,
        placeCount: 4,
        whenMonth: null,
        whenYear: null,
      });

      spies.findById.mockResolvedValue(tripFixture({ status: TripStatus.CANCELLED }));
      await expect(setup.execute({ ...base, status: TripStatus.IDEA })).resolves.toBeDefined();

      spies.findById.mockResolvedValue(tripFixture({ status: TripStatus.IN_PROGRESS }));
      await expect(setup.execute({ ...base, status: TripStatus.IDEA })).rejects.toMatchObject({
        response: { code: 'TRIP_STATUS_NOT_ALLOWED' },
      });
      spies.findById.mockResolvedValue(tripFixture({ status: TripStatus.DONE }));
      await expect(setup.execute({ ...base, status: TripStatus.IDEA })).rejects.toMatchObject({
        response: { code: 'TRIP_STATUS_NOT_ALLOWED' },
      });
    });

    it('SHOULD answer 409 TRIP_HAS_DATED_DATA with the blockers AND change nothing', async () => {
      spies.findById.mockResolvedValue(tripFixture());
      ideaBlockersSpies.execute.mockResolvedValue({
        blockers: [
          { count: 3, kind: 'EXPENSES' },
          { count: 1, kind: 'BUDGET' },
        ],
        total: 4,
      });

      await expect(
        setup.execute({ ...base, countExpenseRows: async () => 3, status: TripStatus.IDEA }),
      ).rejects.toMatchObject({
        response: {
          blockers: [
            { count: 3, kind: 'EXPENSES' },
            { count: 1, kind: 'BUDGET' },
          ],
          code: 'TRIP_HAS_DATED_DATA',
          statusCode: 409,
        },
        status: 409,
      });
      expect(spies.update).not.toHaveBeenCalled();
    });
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
