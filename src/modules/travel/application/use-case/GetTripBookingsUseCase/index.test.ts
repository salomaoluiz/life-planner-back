import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import {
  bookingFixture,
  bookingRepositorySpies,
} from '@travel/domain/entity/mocks/booking.fixture';
import { tripFixture, tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';
import { TripBookingKind, TripBookingStatus } from '@travel/domain/enum';

import { GetTripBookingsUseCase } from './index';

const trips = tripRepositorySpies();
const bookings = bookingRepositorySpies();
const setup = new GetTripBookingsUseCase(trips as never, bookings as never);
const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];
const base = { accessibleOwners: owners, id: 'trip-1', today: '2027-04-01' };

beforeEach(() => {
  jest.resetAllMocks();
  trips.findById.mockResolvedValue(tripFixture());
  bookings.listByTrip.mockResolvedValue([
    bookingFixture({
      endDate: null,
      endTime: null,
      id: 'b2',
      kind: TripBookingKind.FLIGHT,
      startDate: '2027-04-20',
      status: TripBookingStatus.TO_BOOK,
    }),
    bookingFixture({ id: 'b1' }),
  ]);
});

describe('GetTripBookingsUseCase', () => {
  it('SHOULD sort chronologically AND filter only the items, never the whole list', async () => {
    const all = await setup.execute(base);
    const filtered = await setup.execute({ ...base, kind: TripBookingKind.FLIGHT });

    expect(all.items.map((item) => item.id)).toEqual(['b1', 'b2']);
    expect(filtered.items.map((item) => item.id)).toEqual(['b2']);
    expect(filtered.all).toHaveLength(2);
    expect(filtered.canWrite).toBe(true);
  });

  it('SHOULD give only the preview cards on summary, the TO_BOOK first on a planning trip', async () => {
    const result = await setup.execute({ ...base, summary: true });

    expect(result.items).toEqual([]);
    expect(result.preview.map((item) => item.id)).toEqual(['b2', 'b1']);
  });
  it('SHOULD refuse an idea with 422 TRIP_IS_IDEA (spec 164 FR 22)', async () => {
    trips.findById.mockResolvedValue(
      tripFixture({ endDate: undefined, startDate: undefined, status: 'IDEA' as never }),
    );

    await expect(setup.execute(base)).rejects.toMatchObject({
      response: { code: 'TRIP_IS_IDEA' },
      status: 422,
    });
    expect(bookings.listByTrip).not.toHaveBeenCalled();
  });
});
