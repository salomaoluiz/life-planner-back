import { NotFoundException, UnprocessableEntityException } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { tripFixture, tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';
import { TripEstimateMode, TripStatus, TripTravelerKind } from '@travel/domain/enum';

import {
  ensureOwnerWritable,
  isArchived,
  loadReadableTrip,
  requirePlanned,
  toTripView,
  tripRefusal,
} from './index';

const owners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-1' },
];

describe('TripAccess', () => {
  it('SHOULD load a readable trip AND answer 404 for a missing or unreadable one', async () => {
    const spies = tripRepositorySpies();
    const trip = tripFixture();

    spies.findById.mockResolvedValueOnce(trip);
    await expect(loadReadableTrip(spies, owners, 'trip-1')).resolves.toBe(trip);

    spies.findById.mockResolvedValueOnce(null);
    await expect(loadReadableTrip(spies, owners, 'x')).rejects.toThrow(NotFoundException);

    spies.findById.mockResolvedValueOnce(tripFixture({ ownerId: 'someone' }));
    await expect(loadReadableTrip(spies, owners, 'trip-1')).rejects.toThrow(NotFoundException);
  });

  it('SHOULD refuse writes on an archived family only', () => {
    expect(isArchived(owners, { owner: OwnerType.FAMILY, ownerId: 'fam-1' })).toBe(true);
    expect(() =>
      ensureOwnerWritable(owners, { owner: OwnerType.FAMILY, ownerId: 'fam-1' }),
    ).toThrow(UnprocessableEntityException);
    expect(() =>
      ensureOwnerWritable(owners, { owner: OwnerType.USER, ownerId: 'user-1' }),
    ).not.toThrow();
  });

  it('SHOULD narrow a planned trip AND refuse an idea with TRIP_IS_IDEA (spec 164)', () => {
    expect(requirePlanned(tripFixture()).startDate).toBe('2027-04-12');
    expect(() =>
      requirePlanned(
        tripFixture({ endDate: undefined, startDate: undefined, status: TripStatus.IDEA }),
      ),
    ).toThrow(UnprocessableEntityException);
    try {
      requirePlanned(
        tripFixture({ endDate: undefined, startDate: undefined, status: TripStatus.IDEA }),
      );
    } catch (error) {
      expect((error as UnprocessableEntityException).getResponse()).toMatchObject({
        code: 'TRIP_IS_IDEA',
        statusCode: 422,
      });
    }
  });

  it('SHOULD derive the estimate for an idea AND for a planned trip (spec 164 FR 6)', () => {
    const idea = tripFixture({
      endDate: undefined,
      estimateAmount: 900_000,
      estimateMode: TripEstimateMode.PER_PERSON,
      startDate: undefined,
      status: TripStatus.IDEA,
      travelers: [
        {
          formerMember: false,
          id: '1',
          kind: TripTravelerKind.MEMBER,
          name: 'A',
          travelModeOff: false,
          userId: 'u1',
        },
        {
          formerMember: false,
          id: '2',
          kind: TripTravelerKind.GUEST,
          name: 'B',
          travelModeOff: false,
          userId: null,
        },
        {
          formerMember: false,
          id: '3',
          kind: TripTravelerKind.GUEST,
          name: 'C',
          travelModeOff: false,
          userId: null,
        },
      ],
      whenYear: 2028,
    });
    const ideaView = toTripView(idea, owners, '2027-01-01', 4);

    expect(ideaView.estimate).toEqual({
      amount: 900_000,
      mode: 'PER_PERSON',
      perPerson: 900_000,
      total: 2_700_000,
    });
    expect(ideaView.idea).toEqual({
      durationDays: null,
      placeCount: 4,
      whenMonth: null,
      whenYear: 2028,
    });

    const planned = tripFixture({
      estimateAmount: 1_500_000,
      estimateMode: TripEstimateMode.TOTAL,
    });

    expect(toTripView(planned, owners, '2027-01-01').estimate).toEqual({
      amount: 1_500_000,
      mode: 'TOTAL',
      perDay: 100_000,
      perPerson: 750_000,
      total: 1_500_000,
    });
    expect(toTripView(planned, owners, '2027-01-01')).not.toHaveProperty('idea');
    expect(toTripView(idea, owners, '2027-01-01')).not.toHaveProperty('suggestedStatus');
  });

  it('SHOULD build 422 refusals with a code', () => {
    expect(tripRefusal('X', 'msg').getResponse()).toEqual({
      code: 'X',
      message: 'msg',
      statusCode: 422,
    });
  });

  it('SHOULD add the suggestion to the view, never for an archived family', () => {
    const started = tripFixture({ startDate: '2027-04-01' });

    expect(toTripView(started, owners, '2027-04-05')).toMatchObject({
      readOnly: false,
      suggestedStatus: TripStatus.IN_PROGRESS,
    });
    expect(toTripView(started, owners, '2027-03-01')).not.toHaveProperty('suggestedStatus');

    const archived = tripFixture({
      owner: OwnerType.FAMILY,
      ownerId: 'fam-1',
      startDate: '2027-04-01',
    });

    expect(toTripView(archived, owners, '2027-04-05')).toEqual({
      ...archived,
      closingAvailable: false,
      estimate: null,
      readOnly: true,
    });
    expect(
      toTripView(tripFixture({ endDate: '2027-04-05' }), owners, '2027-04-05').closingAvailable,
    ).toBe(true);
  });
});
