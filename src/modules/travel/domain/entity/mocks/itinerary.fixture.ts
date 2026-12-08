import { TripItineraryDayEntity } from '@travel/domain/entity/TripItineraryDayEntity';
import { TripItineraryItemEntity } from '@travel/domain/entity/TripItineraryItemEntity';
import { TripItineraryItemKind } from '@travel/domain/enum';
import { ITripItineraryRepository } from '@travel/domain/repository';

export function dayFixture(
  overrides: Partial<TripItineraryDayEntity> = {},
): TripItineraryDayEntity {
  return {
    date: '2027-04-14',
    destinationId: null,
    id: 'day-1',
    title: null,
    tripId: 'trip-1',
    ...overrides,
  };
}
export function itemFixture(
  overrides: Partial<TripItineraryItemEntity> = {},
): TripItineraryItemEntity {
  return {
    bookingEvent: null,
    bookingId: null,
    day: '2027-04-14',
    endTime: null,
    id: 'item-1',
    kind: TripItineraryItemKind.NOTE,
    notes: null,
    placeId: null,
    position: 0,
    startTime: null,
    title: 'Check-in',
    tripId: 'trip-1',
    ...overrides,
  };
}
export function itineraryRepositorySpies(): Record<keyof ITripItineraryRepository, jest.Mock> {
  const spies = {
    countByDay: jest.fn(),
    countByTrip: jest.fn(),
    createBookingItem: jest.fn(),
    createItem: jest.fn(),
    deleteDay: jest.fn(),
    deleteItem: jest.fn(),
    deleteItems: jest.fn(),
    findItem: jest.fn(),
    listDays: jest.fn(),
    listItems: jest.fn(),
    moveBookingItem: jest.fn(),
    saveItem: jest.fn(),
    setOrder: jest.fn(),
    upsertDay: jest.fn(),
    withTripLock: jest.fn(),
  };

  return spies;
}
// `withTripLock` just runs the work in tests.
export function passLock(spies: Record<keyof ITripItineraryRepository, jest.Mock>): void {
  spies.withTripLock.mockImplementation(async (_tripId: string, work: () => Promise<unknown>) =>
    work(),
  );
}
