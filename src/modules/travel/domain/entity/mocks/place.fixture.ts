import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { TripPlaceCategoryEntity } from '@travel/domain/entity/TripPlaceCategoryEntity';
import { TripPlaceEntity, VisitedPlaceEntity } from '@travel/domain/entity/TripPlaceEntity';
import { TripPlacePriority } from '@travel/domain/enum';
import { ITripPlaceCategoryRepository, ITripPlaceRepository } from '@travel/domain/repository';

export function categoryFixture(
  overrides: Partial<TripPlaceCategoryEntity> = {},
): TripPlaceCategoryEntity {
  return {
    archived: false,
    color: '#E8590C',
    icon: 'food',
    id: 'cat-1',
    name: 'Food',
    nameKey: 'food',
    owner: OwnerType.USER,
    ownerId: 'user-1',
    suggestionKey: null,
    ...overrides,
  };
}
export function categoryRepositorySpies(): Record<keyof ITripPlaceCategoryRepository, jest.Mock> {
  return {
    countByOwner: jest.fn(),
    create: jest.fn(),
    deleteById: jest.fn(),
    deleteByOwner: jest.fn(),
    findById: jest.fn(),
    findByIds: jest.fn(),
    findByNameKey: jest.fn(),
    findBySuggestionKey: jest.fn(),
    listWithCounts: jest.fn(),
    update: jest.fn(),
  };
}
export function placeFixture(overrides: Partial<TripPlaceEntity> = {}): TripPlaceEntity {
  return {
    address: null,
    categoryId: null,
    cost: null,
    destinationId: null,
    id: 'place-1',
    mapsUrl: null,
    name: 'Livraria Lello',
    notes: null,
    openingHours: null,
    priority: TripPlacePriority.WANT,
    tripId: 'trip-1',
    visit: null,
    ...overrides,
  };
}
export function placeRepositorySpies(): Record<keyof ITripPlaceRepository, jest.Mock> {
  return {
    clearVisit: jest.fn(),
    countByTrip: jest.fn(),
    create: jest.fn(),
    deleteById: jest.fn(),
    findById: jest.fn(),
    listByTrip: jest.fn(),
    listVisited: jest.fn(),
    setVisit: jest.fn(),
    update: jest.fn(),
  };
}
export function visitedFixture(overrides: Partial<VisitedPlaceEntity> = {}): VisitedPlaceEntity {
  return {
    ...placeFixture({ visit: { rating: 5, recommend: true, visitedOn: '2027-04-20' } }),
    categoryKey: null,
    countryCode: 'PT',
    destinationName: 'Porto',
    tripName: 'Portugal trip',
    tripOwner: OwnerType.USER,
    tripOwnerId: 'user-1',
    ...overrides,
  };
}
