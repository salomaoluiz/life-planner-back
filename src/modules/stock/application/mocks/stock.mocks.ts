import { Test } from '@nestjs/testing';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import BrandEntity from '@stock/domain/entity/BrandEntity';
import MarketEntity from '@stock/domain/entity/MarketEntity';
import StockEntityFixture from '@stock/domain/entity/mocks/StockEntity.fixture';
import PurchaseEntity, { PurchaseStatuses } from '@stock/domain/entity/PurchaseEntity';
import ShoppingListEntity from '@stock/domain/entity/ShoppingListEntity';
import ShoppingListRowEntity, {
  ShoppingListRowOrigins,
} from '@stock/domain/entity/ShoppingListRowEntity';
import StockCategoryEntity, { StockCatalogStatus } from '@stock/domain/entity/StockCategoryEntity';
import { StockUnits } from '@stock/domain/entity/StockEntity';
import StockLocationEntity from '@stock/domain/entity/StockLocationEntity';
import StockLotEntity from '@stock/domain/entity/StockLotEntity';
import { PurchaseRowRecord, ShoppingRowRecord } from '@stock/domain/repository';

export const userId = 'user-id';
export const familyId = 'family-id';
export const accessibleOwners = [
  { owner: OwnerType.USER, ownerId: userId },
  { owner: OwnerType.FAMILY, ownerId: familyId },
];
export const archivedOwners = [
  { owner: OwnerType.USER, ownerId: userId },
  { archived: true, owner: OwnerType.FAMILY, ownerId: familyId },
];
export function day(value: string) {
  return new Date(`${value}T00:00:00.000Z`);
}
export const today = day('2026-11-10');
const date = day('2026-01-01');

type Provider = { provide: (new (...args: never[]) => unknown) | string; useValue: unknown };

export function brand(id: string, extra: Partial<BrandEntity> = {}) {
  return new BrandEntity({
    barcodes: [],
    createdAt: date,
    id,
    isDefault: false,
    itemId: 'item',
    name: `Brand ${id}`,
    updatedAt: date,
    ...extra,
  });
}
export function brandRepositoryMock() {
  return {
    countLots: jest.fn().mockResolvedValue(0),
    create: jest.fn().mockResolvedValue(undefined),
    delete: jest.fn().mockResolvedValue(undefined),
    dismissGroup: jest.fn().mockResolvedValue(undefined),
    findDismissedKeys: jest.fn().mockResolvedValue([]),
    findGroupCandidates: jest.fn().mockResolvedValue({ items: [], pairs: [] }),
    findLastPurchaseDates: jest.fn().mockResolvedValue(new Map()),
    findPricePoints: jest.fn().mockResolvedValue([]),
    groupKey: jest.fn().mockResolvedValue('a'.repeat(32)),
    merge: jest.fn().mockResolvedValue(undefined),
    split: jest.fn().mockResolvedValue('new-item'),
    update: jest.fn().mockResolvedValue(undefined),
  };
}
export async function build<T>(
  useCase: new (...args: never[]) => T,
  providers: Provider[],
): Promise<T> {
  const module = await Test.createTestingModule({
    providers: [useCase as never, ...providers],
  }).compile();

  return module.get<T>(useCase as never);
}
export function catalogRepositoryMock() {
  return {
    countItemsByCategory: jest.fn().mockResolvedValue(new Map()),
    countItemsByLocation: jest.fn().mockResolvedValue(new Map()),
    createCategories: jest.fn().mockResolvedValue([]),
    createCategory: jest.fn(),
    createLocation: jest.fn(),
    createLocations: jest.fn().mockResolvedValue([]),
    deleteByOwner: jest.fn().mockResolvedValue(undefined),
    deleteCategory: jest.fn().mockResolvedValue(undefined),
    deleteLocation: jest.fn().mockResolvedValue(undefined),
    findCatalogByOwners: jest
      .fn()
      .mockResolvedValue({ categories: [], locations: [], shoppingLists: [] }),
    findCategories: jest.fn().mockResolvedValue([]),
    findCategoryById: jest.fn(),
    findLocationById: jest.fn(),
    findLocations: jest.fn().mockResolvedValue([]),
    setCategoryStatus: jest.fn().mockResolvedValue(undefined),
    setLocationStatus: jest.fn().mockResolvedValue(undefined),
    updateCategory: jest.fn(),
    updateLocation: jest.fn(),
  };
}
export function category(id: string, extra: Partial<StockCategoryEntity> = {}) {
  return new StockCategoryEntity({
    color: '#8A8F98',
    createdAt: date,
    icon: 'package-variant',
    id,
    name: `Category ${id}`,
    owner: OwnerType.USER,
    ownerId: userId,
    status: StockCatalogStatus.ACTIVE,
    updatedAt: date,
    ...extra,
  });
}
export function embeddingsMock() {
  return { embed: jest.fn().mockResolvedValue(null) };
}
export function item(
  lots: StockLotEntity[] = [],
  build_?: (f: StockEntityFixture) => StockEntityFixture,
) {
  // Every item has at least one brand (spec 133 FR 3): the default one, which the lots reference.
  const fixture = new StockEntityFixture()
    .withId('item')
    .withOwnerId(userId)
    .withLots(lots)
    .withBrands([brand('brand', { isDefault: true, name: 'Sem marca' })]);

  return (build_ ? build_(fixture) : fixture).build();
}
export function location(id: string, extra: Partial<StockLocationEntity> = {}) {
  return new StockLocationEntity({
    color: '#8A8F98',
    createdAt: date,
    icon: 'package-variant',
    id,
    name: `Location ${id}`,
    owner: OwnerType.USER,
    ownerId: userId,
    status: StockCatalogStatus.ACTIVE,
    updatedAt: date,
    ...extra,
  });
}
export function lot(id: string, quantity: number, extra: Partial<StockLotEntity> = {}) {
  return new StockLotEntity({
    brandId: 'brand',
    createdAt: date,
    id,
    itemId: 'item',
    quantity,
    ...extra,
  });
}
export function shoppingList(id: string, extra: Partial<ShoppingListEntity> = {}) {
  return new ShoppingListEntity({
    createdAt: date,
    currency: 'BRL',
    id,
    isDefault: false,
    name: `List ${id}`,
    owner: OwnerType.USER,
    ownerId: userId,
    purchaseIntervalDays: 7,
    status: StockCatalogStatus.ACTIVE,
    updatedAt: date,
    ...extra,
  });
}
export function shoppingListRepositoryMock() {
  return {
    addRow: jest.fn(),
    create: jest.fn(),
    deleteByOwner: jest.fn().mockResolvedValue(undefined),
    deleteRow: jest.fn().mockResolvedValue(undefined),
    ensureDefault: jest.fn(),
    findById: jest.fn(),
    findByOwners: jest.fn().mockResolvedValue([]),
    findClosedPurchaseDates: jest.fn().mockResolvedValue(new Map()),
    findRestockRows: jest.fn().mockResolvedValue([]),
    findRowById: jest.fn(),
    findRowsByLists: jest.fn().mockResolvedValue([]),
    update: jest.fn(),
    updateRow: jest.fn(),
  };
}
export function stockRepositoryMock() {
  return {
    applyGestureChange: jest.fn(),
    applyMovement: jest.fn(),
    applyRoutineConsumption: jest.fn().mockResolvedValue({ items: [] }),
    create: jest.fn(),
    delete: jest.fn().mockResolvedValue(undefined),
    deleteByOwner: jest.fn().mockResolvedValue(0),
    existsByOwner: jest.fn().mockResolvedValue(false),
    findByBarcode: jest.fn().mockResolvedValue([]),
    findById: jest.fn(),
    findByIds: jest.fn().mockResolvedValue([]),
    findByLotId: jest.fn(),
    findByNameKeys: jest.fn().mockResolvedValue([]),
    findByOwners: jest.fn().mockResolvedValue([]),
    findFirstDiscardDate: jest.fn().mockResolvedValue(null),
    findFrequentItemIds: jest.fn().mockResolvedValue([]),
    findMovementDays: jest.fn().mockResolvedValue([]),
    findMovements: jest.fn().mockResolvedValue([]),
    findRoutineConsumptionValues: jest.fn().mockResolvedValue([]),
    findSnapshots: jest.fn().mockResolvedValue([]),
    findStaleForecastItemIds: jest.fn().mockResolvedValue([]),
    findWasteGroups: jest.fn().mockResolvedValue([]),
    findWasteItems: jest.fn().mockResolvedValue([]),
    findWasteRows: jest.fn().mockResolvedValue([]),
    refreshForecasts: jest.fn().mockResolvedValue(undefined),
    revertRoutineGesture: jest.fn().mockResolvedValue({ items: [], restored: [] }),
    setLeftoverDismissal: jest.fn().mockResolvedValue(undefined),
    update: jest.fn(),
  };
}
export function suggestionRepositoryMock() {
  return {
    findEmbeddingText: jest.fn(),
    findSuggestions: jest.fn().mockResolvedValue([]),
    findWithoutEmbedding: jest.fn().mockResolvedValue([]),
    setEmbedding: jest.fn().mockResolvedValue(undefined),
  };
}
// An item row (`item` given) or a text row, on `list`.
export function market(id: string, extra: Partial<MarketEntity> = {}) {
  return new MarketEntity({
    createdAt: date,
    id,
    name: `Market ${id}`,
    owner: OwnerType.USER,
    ownerId: userId,
    status: StockCatalogStatus.ACTIVE,
    updatedAt: date,
    ...extra,
  });
}
export function marketRepositoryMock() {
  return {
    create: jest.fn(),
    deleteByOwner: jest.fn().mockResolvedValue(undefined),
    findById: jest.fn(),
    findByOwners: jest.fn().mockResolvedValue([]),
    update: jest.fn(),
  };
}
export function purchase(id: string, extra: Partial<PurchaseEntity> = {}) {
  return new PurchaseEntity({
    currency: 'BRL',
    id,
    lastActivityAt: date,
    listId: 'list-id',
    marketId: 'market-id',
    owner: OwnerType.USER,
    ownerId: userId,
    purchaseDate: date,
    startedAt: date,
    status: PurchaseStatuses.OPEN,
    ...extra,
  });
}
export function purchaseRepositoryMock() {
  return {
    clearDraft: jest.fn().mockResolvedValue(undefined),
    close: jest.fn(),
    create: jest.fn(),
    deleteByOwner: jest.fn().mockResolvedValue(undefined),
    deleteClosed: jest.fn(),
    deleteRow: jest.fn(),
    discardIdle: jest.fn().mockResolvedValue(0),
    findById: jest.fn(),
    findByList: jest.fn().mockResolvedValue([]),
    findClosedByList: jest.fn().mockResolvedValue([]),
    findEventsAfter: jest.fn().mockResolvedValue([]),
    findLastPrices: jest.fn().mockResolvedValue(new Map()),
    findOtherCarts: jest.fn().mockResolvedValue([]),
    findPending: jest.fn().mockResolvedValue([]),
    findPriceHistory: jest.fn().mockResolvedValue([]),
    findRows: jest.fn().mockResolvedValue([]),
    findUsedRowIds: jest.fn().mockResolvedValue([]),
    mergeInto: jest.fn(),
    saveDraft: jest.fn(),
    setClosing: jest.fn(),
    transition: jest.fn(),
    updateClosed: jest.fn(),
    upsertRow: jest.fn(),
  };
}
export function purchaseRow(id: string, extra: Partial<PurchaseRowRecord> = {}): PurchaseRowRecord {
  return {
    checkedAt: date,
    id,
    purchaseId: 'purchase-id',
    state: 'IN_CART',
    unknownPrice: false,
    ...extra,
  };
}
export function shoppingRow(
  id: string,
  list: ShoppingListEntity,
  extra: {
    description?: string;
    item?: ShoppingRowRecord['item'];
    origin?: ShoppingListRowOrigins;
    price?: number;
    quantity?: number;
  } = {},
): ShoppingRowRecord {
  return {
    item: extra.item,
    list,
    row: new ShoppingListRowEntity({
      createdAt: date,
      description: extra.item ? undefined : (extra.description ?? 'Candle'),
      estimatedUnitPriceCents: extra.item ? undefined : extra.price,
      id,
      itemId: extra.item?.id,
      listId: list.id,
      origin: extra.origin ?? ShoppingListRowOrigins.MANUAL,
      quantity: extra.quantity ?? 1,
      unit: extra.item ? undefined : StockUnits.UNIT,
      updatedAt: date,
    }),
  };
}
