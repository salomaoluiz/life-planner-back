import { NotFoundException } from '@nestjs/common';

import { TripDestinationGeoStatus, TripStatus } from '@travel/domain/enum';

import {
  archivedOwners,
  checklistItemFixture,
  checklistSpies,
  owners,
  setup,
  tripFixture,
  tripSpies,
} from './index.mocks';

const base = { accessibleOwners: owners, today: '2026-12-08', tripId: 'trip-1' };

describe('GetTripChecklistUseCase', () => {
  beforeEach(() => {
    checklistSpies.listByTrip.mockResolvedValue([
      checklistItemFixture({ daysBefore: null, id: 'none', title: 'Zeta' }),
      checklistItemFixture({ daysBefore: 160, id: 'late', title: 'Passport' }),
      checklistItemFixture({ daysBefore: 10, doneAt: new Date(), id: 'done' }),
    ]);
  });

  it('SHOULD return the items in FR 7 order with counts, next deadline AND the suggested preset', async () => {
    const result = await setup.execute(base);

    expect(result.items.map((item) => item.id)).toEqual(['late', 'none', 'done']);
    expect(result.items[0]).toMatchObject({ dueDate: '2026-11-03', state: 'LATE' });
    expect(result.counts).toEqual({ done: 1, dueSoon: 0, late: 1, noDeadline: 1, total: 3 });
    expect(result.nextDue).toBe('2026-11-03');
    expect(result.suggestedPreset).toBe('INTERNATIONAL');
    expect(result.canWrite).toBe(true);
  });
  it('SHOULD cut the summary to the pending preview', async () => {
    const result = await setup.execute({ ...base, summary: true });

    expect(result.items.map((item) => item.id)).toEqual(['late', 'none']);
  });
  it('SHOULD suggest DOMESTIC for Brazilian destinations', async () => {
    tripSpies.findById.mockResolvedValue(
      tripFixture({
        destinations: [
          {
            countryCode: 'BR',
            geo: null,
            geoStatus: TripDestinationGeoStatus.PENDING,
            id: 'd',
            name: 'Rio',
          },
        ],
      }),
    );

    await expect(setup.execute(base)).resolves.toMatchObject({ suggestedPreset: 'DOMESTIC' });
  });
  it('SHOULD be read only for an archived family AND a cancelled trip', async () => {
    await expect(
      setup.execute({ ...base, accessibleOwners: archivedOwners }),
    ).resolves.toMatchObject({
      canWrite: false,
    });

    tripSpies.findById.mockResolvedValue(tripFixture({ status: TripStatus.CANCELLED }));
    await expect(setup.execute(base)).resolves.toMatchObject({ canWrite: false });
  });
  it('SHOULD answer 404 for a trip the caller cannot read', async () => {
    tripSpies.findById.mockResolvedValue(tripFixture({ ownerId: 'other' }));

    await expect(setup.execute(base)).rejects.toBeInstanceOf(NotFoundException);
  });
  it('SHOULD refuse an idea with 422 TRIP_IS_IDEA (spec 164 FR 22)', async () => {
    tripSpies.findById.mockResolvedValue(
      tripFixture({ endDate: undefined, startDate: undefined, status: 'IDEA' as never }),
    );

    await expect(setup.execute(base)).rejects.toMatchObject({
      response: { code: 'TRIP_IS_IDEA' },
      status: 422,
    });
  });
});
