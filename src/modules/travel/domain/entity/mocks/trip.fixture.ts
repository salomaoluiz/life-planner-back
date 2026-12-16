import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { TripEntity } from '@travel/domain/entity/TripEntity';
import { TripDestinationGeoStatus, TripStatus, TripTravelerKind } from '@travel/domain/enum';
import { ITripRepository } from '@travel/domain/repository';

export function tripFixture(overrides: Partial<TripEntity> = {}): TripEntity {
  return {
    closedAt: null,
    color: '#4F5BD5',
    creatorId: 'user-1',
    currency: null,
    destinations: [
      {
        countryCode: 'PT',
        geo: null,
        geoStatus: TripDestinationGeoStatus.PENDING,
        id: 'dest-1',
        name: 'Lisbon',
      },
      {
        countryCode: 'PT',
        geo: null,
        geoStatus: TripDestinationGeoStatus.PENDING,
        id: 'dest-2',
        name: 'Porto',
      },
    ],
    endDate: '2027-04-26',
    icon: 'airplane',
    id: 'trip-1',
    name: 'Portugal trip',
    owner: OwnerType.USER,
    ownerId: 'user-1',
    startDate: '2027-04-12',
    status: TripStatus.PLANNING,
    statusChangedAt: new Date('2026-12-01T10:00:00.000Z'),
    travelers: [
      {
        formerMember: false,
        id: 'tr-1',
        kind: TripTravelerKind.MEMBER,
        name: 'Test User',
        travelModeOff: false,
        userId: 'user-1',
      },
      {
        formerMember: false,
        id: 'tr-2',
        kind: TripTravelerKind.GUEST,
        name: 'Guest One',
        travelModeOff: false,
        userId: null,
      },
    ],
    ...overrides,
  };
}
export function tripRepositorySpies(): Record<keyof ITripRepository, jest.Mock> {
  return {
    convertMembersToGuests: jest.fn(),
    count: jest.fn(),
    create: jest.fn(),
    deleteById: jest.fn(),
    deleteByOwner: jest.fn(),
    findActiveTravelModeTrips: jest.fn(),
    findById: jest.fn(),
    findByIds: jest.fn(),
    findGuestNames: jest.fn(),
    findHomeCandidates: jest.fn(),
    findLookups: jest.fn(),
    list: jest.fn(),
    listCandidates: jest.fn(),
    setHomeDismissed: jest.fn(),
    setTravelModeOff: jest.fn(),
    update: jest.fn(),
  };
}
