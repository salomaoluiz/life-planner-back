import { TripCalendarFeedEntity } from '@travel/domain/entity/TripCalendarFeedEntity';
import { ITripCalendarFeedRepository } from '@travel/domain/repository';

export function feedFixture(
  overrides: Partial<TripCalendarFeedEntity> = {},
): TripCalendarFeedEntity {
  return {
    createdAt: new Date('2026-12-02T10:00:00.000Z'),
    id: '2f6c1d0e-8a4b-4c1e-9a77-0b5a1e3c9d11',
    includeItinerary: true,
    includeTrip: true,
    lastFetchedAt: null,
    locale: 'pt-BR',
    rotatedAt: null,
    tripId: 'trip-1',
    userId: 'user-1',
    version: 1,
    ...overrides,
  };
}
export function feedRepositorySpies(): Record<keyof ITripCalendarFeedRepository, jest.Mock> {
  return {
    create: jest.fn(),
    delete: jest.fn(),
    findById: jest.fn(),
    findByTripAndUser: jest.fn(),
    rotate: jest.fn(),
    touchFetched: jest.fn(),
    update: jest.fn(),
  };
}
