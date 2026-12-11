import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { TripPackingItemEntity } from '@travel/domain/entity/TripPackingItemEntity';
import { TripPackingTemplateEntity } from '@travel/domain/entity/TripPackingTemplateEntity';
import { PackingQuantityMode } from '@travel/domain/enum';
import { ITripPackingRepository, ITripPackingTemplateRepository } from '@travel/domain/repository';

export function packingItemFixture(
  overrides: Partial<TripPackingItemEntity> = {},
): TripPackingItemEntity {
  return {
    category: 'Clothes',
    categoryKey: 'clothes',
    createdAt: new Date('2026-12-01T10:00:00Z'),
    createdBy: 'user-1',
    id: 'pack-1',
    name: 'Socks',
    nameKey: 'socks',
    notes: null,
    packedAt: null,
    packedBy: null,
    quantity: null,
    quantityMax: null,
    quantityMode: PackingQuantityMode.NONE,
    toBuy: false,
    travelerId: null,
    tripId: 'trip-1',
    updatedAt: new Date('2026-12-01T10:00:00Z'),
    ...overrides,
  };
}
export function packingRepositorySpies(): Record<keyof ITripPackingRepository, jest.Mock> {
  return {
    countByTrip: jest.fn(),
    countCategories: jest.fn(),
    createMany: jest.fn(),
    deleteById: jest.fn(),
    findById: jest.fn(),
    listByTrip: jest.fn(),
    renameCategory: jest.fn(),
    setPacked: jest.fn(),
    unpack: jest.fn(),
    update: jest.fn(),
    withTripLock: jest.fn(async (_tripId: string, work: () => Promise<unknown>) => work()),
  };
}
export function packingTemplateFixture(
  overrides: Partial<TripPackingTemplateEntity> = {},
): TripPackingTemplateEntity {
  return {
    id: 'ptpl-1',
    items: [
      {
        category: 'Clothes',
        name: 'Socks',
        notes: null,
        perTraveler: true,
        quantity: 1,
        quantityMax: 7,
        quantityMode: PackingQuantityMode.PER_DAY,
      },
    ],
    name: 'My bag',
    nameKey: 'my bag',
    owner: OwnerType.USER,
    ownerId: 'user-1',
    ...overrides,
  };
}
export function packingTemplateRepositorySpies(): Record<
  keyof ITripPackingTemplateRepository,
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
