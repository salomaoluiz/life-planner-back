import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { TripChecklistItemEntity } from '@travel/domain/entity/TripChecklistItemEntity';
import { TripChecklistTemplateEntity } from '@travel/domain/entity/TripChecklistTemplateEntity';
import { TripChecklistGroup } from '@travel/domain/enum';
import {
  ITripChecklistRepository,
  ITripChecklistTemplateRepository,
} from '@travel/domain/repository';

export function checklistItemFixture(
  overrides: Partial<TripChecklistItemEntity> = {},
): TripChecklistItemEntity {
  return {
    createdAt: new Date('2026-12-01T10:00:00Z'),
    createdBy: 'user-1',
    daysBefore: 30,
    doneAt: null,
    doneBy: null,
    group: TripChecklistGroup.DOCUMENTS,
    id: 'item-1',
    notes: null,
    title: 'Passport',
    titleKey: 'passport',
    travelerId: null,
    tripId: 'trip-1',
    ...overrides,
  };
}
export function checklistRepositorySpies(): Record<keyof ITripChecklistRepository, jest.Mock> {
  return {
    countByTrip: jest.fn(),
    countsForTrips: jest.fn(),
    createMany: jest.fn(),
    deleteById: jest.fn(),
    findById: jest.fn(),
    listByTrip: jest.fn(),
    setDone: jest.fn(),
    update: jest.fn(),
    withTripLock: jest.fn(async (_tripId: string, work: () => Promise<unknown>) => work()),
  };
}
export function checklistTemplateFixture(
  overrides: Partial<TripChecklistTemplateEntity> = {},
): TripChecklistTemplateEntity {
  return {
    id: 'tpl-1',
    items: [
      {
        daysBefore: 7,
        group: TripChecklistGroup.MONEY,
        notes: null,
        perTraveler: false,
        title: 'Tell the bank about the trip',
      },
    ],
    name: 'Europe with kids',
    nameKey: 'europe with kids',
    owner: OwnerType.USER,
    ownerId: 'user-1',
    ...overrides,
  };
}
export function checklistTemplateRepositorySpies(): Record<
  keyof ITripChecklistTemplateRepository,
  jest.Mock
> {
  return {
    countByOwner: jest.fn(),
    create: jest.fn(),
    deleteById: jest.fn(),
    deleteByOwner: jest.fn(),
    findById: jest.fn(),
    findByNameKey: jest.fn(),
    listSummaries: jest.fn(),
    replace: jest.fn(),
  };
}
