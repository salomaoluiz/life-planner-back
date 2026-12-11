import { UnprocessableEntityException } from '@nestjs/common';

import { TripStatus } from '@travel/domain/enum';

import {
  archivedOwners,
  checklistItemFixture,
  checklistSpies,
  owners,
  setup,
  tripFixture,
  tripSpies,
} from './index.mocks';

const base = {
  accessibleOwners: owners,
  daysBefore: 30,
  title: '  Seguro   viagem ',
  tripId: 'trip-1',
  userId: 'user-1',
};

describe('CreateChecklistItemsUseCase', () => {
  beforeEach(() => {
    checklistSpies.countByTrip.mockResolvedValue(0);
    checklistSpies.createMany.mockImplementation(async (_t, items) =>
      items.map((item: object, index: number) =>
        checklistItemFixture({ ...item, id: `i-${index}` }),
      ),
    );
  });

  it('SHOULD create one item with a normalized title AND its key', async () => {
    const result = await setup.execute(base);

    expect(result.items).toHaveLength(1);
    expect(checklistSpies.createMany).toHaveBeenCalledWith(
      'trip-1',
      [
        expect.objectContaining({
          daysBefore: 30,
          group: 'OTHER',
          title: 'Seguro viagem',
          titleKey: 'seguro viagem',
          travelerId: null,
        }),
      ],
      'user-1',
    );
  });
  it('SHOULD create one item per traveler of the trip', async () => {
    await setup.execute({ ...base, perTraveler: true });

    expect(
      checklistSpies.createMany.mock.calls[0][1].map(
        (item: { travelerId: string }) => item.travelerId,
      ),
    ).toEqual(['tr-1', 'tr-2']);
  });
  it('SHOULD refuse a responsible who is not a traveler of the trip', async () => {
    await expect(setup.execute({ ...base, travelerId: 'nobody' })).rejects.toMatchObject({
      response: { code: 'CHECKLIST_TRAVELER_INVALID' },
    });
  });
  it('SHOULD refuse perTraveler together with a responsible', async () => {
    await expect(
      setup.execute({ ...base, perTraveler: true, travelerId: 'tr-1' }),
    ).rejects.toThrow();
  });
  it('SHOULD write nothing when the batch exceeds 200 AND report limit and count', async () => {
    checklistSpies.countByTrip.mockResolvedValue(199);

    await expect(setup.execute({ ...base, perTraveler: true })).rejects.toMatchObject({
      response: { code: 'TRIP_CHECKLIST_LIMIT', count: 201, limit: 200 },
    });
    expect(checklistSpies.createMany).not.toHaveBeenCalled();
  });
  it('SHOULD refuse an archived family AND a cancelled trip but accept a DONE trip', async () => {
    await expect(
      setup.execute({ ...base, accessibleOwners: archivedOwners }),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);

    tripSpies.findById.mockResolvedValue(tripFixture({ status: TripStatus.CANCELLED }));
    await expect(setup.execute(base)).rejects.toMatchObject({
      response: { code: 'TRIP_CANCELLED_READ_ONLY' },
    });

    tripSpies.findById.mockResolvedValue(tripFixture({ status: TripStatus.DONE }));
    await expect(setup.execute(base)).resolves.toBeDefined();
  });
});
