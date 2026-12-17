import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { tripFixture } from '@travel/domain/entity/mocks/trip.fixture';
import { TripEstimateMode, TripStatus, TripTravelerKind } from '@travel/domain/enum';

import { setup, spies } from './index.mocks';

const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];

describe('GetTripByIdUseCase', () => {
  it('SHOULD return the view with the suggestion of the day', async () => {
    spies.findById.mockResolvedValue(tripFixture({ startDate: '2027-04-01' }));

    const view = await setup.execute({
      accessibleOwners: owners,
      id: 'trip-1',
      today: '2027-04-05',
    });

    expect(view).toMatchObject({ readOnly: false, suggestedStatus: 'IN_PROGRESS' });
  });

  it('SHOULD read an idea with its place count AND derived estimate (spec 164)', async () => {
    spies.findById.mockResolvedValue(
      tripFixture({
        durationDays: 10,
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
        whenMonth: 4,
        whenYear: 2028,
      }),
    );
    spies.countPlaces.mockResolvedValue({ 'trip-1': 4 });

    const view = await setup.execute({
      accessibleOwners: owners,
      id: 'trip-1',
      today: '2027-04-05',
    });

    expect(spies.countPlaces).toHaveBeenCalledWith(['trip-1']);
    expect(view.estimate).toEqual({
      amount: 900_000,
      mode: 'PER_PERSON',
      perDay: 270_000,
      perPerson: 900_000,
      total: 2_700_000,
    });
    expect(view.idea).toEqual({
      durationDays: 10,
      placeCount: 4,
      whenMonth: 4,
      whenYear: 2028,
    });
    expect(view).not.toHaveProperty('suggestedStatus');
    expect(view.startDate).toBeUndefined();
  });

  it('SHOULD answer 404 for an unreadable trip AND 400 for a malformed day', async () => {
    spies.findById.mockResolvedValue(null);

    await expect(
      setup.execute({ accessibleOwners: owners, id: 'x', today: '2027-04-05' }),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      setup.execute({ accessibleOwners: owners, id: 'x', today: 'yesterday' }),
    ).rejects.toMatchObject({ status: 400 });
  });
});
