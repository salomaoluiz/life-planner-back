import BrandEntity from '@stock/domain/entity/BrandEntity';
import { OwnerAccess } from '@stock/domain/entity/OwnerAccess';
import ShoppingListEntity from '@stock/domain/entity/ShoppingListEntity';
import ShoppingListRowEntity, {
  ShoppingListRowOrigins,
} from '@stock/domain/entity/ShoppingListRowEntity';
import { StockCatalogStatus } from '@stock/domain/entity/StockCategoryEntity';
import { StockUnits } from '@stock/domain/entity/StockEntity';
import { PricePoint } from '@stock/domain/service/BrandPrices';

export interface AddShoppingListRowParams {
  description?: string;
  estimatedUnitPriceCents?: number;
  itemId?: string;
  listId: string;
  quantity: number;
  userId: string;
  // Spec 118 FR 18: the undo of a removal restores the row with its origin and clears the item's dismissal.
  origin?: ShoppingListRowOrigins;
  restore?: boolean;
  unit?: StockUnits;
}
export interface CreateShoppingListParams {
  currency: string;
  isDefault: boolean;
  name: string;
  owner: OwnerAccess['owner'];
  ownerId: string;
}
export type IShoppingListRepository = {
  // `merged`: the item was already on the list, the quantities were summed (FR 14).
  addRow(params: AddShoppingListRowParams): Promise<{ merged: boolean; row: ShoppingRowRecord }>;
  // Creates the list (clearing the previous default when `isDefault`) in one transaction.
  create(params: CreateShoppingListParams): Promise<ShoppingListEntity>;
  // Deletes the lists of the owner (rows cascade). Idempotent.
  deleteByOwner(access: OwnerAccess): Promise<void>;
  // Removes the row; an item row of an item below its minimum records the dismissal (FR 11).
  deleteRow(rowId: string, userId: string): Promise<void>;
  // The owner's active default list, created when missing (unique index: concurrent calls create one).
  ensureDefault(access: OwnerAccess, name: string): Promise<ShoppingListEntity>;
  // The dates of the last (up to 7) CLOSED purchases of each list, newest first (spec 123 FR 10-11).
  findById(id: string): Promise<ShoppingListEntity | undefined>;
  findByOwners(owners: OwnerAccess[], includeArchived: boolean): Promise<ShoppingListEntity[]>;
  findClosedPurchaseDates(listIds: string[]): Promise<Map<string, Date[]>>;
  // AUTO and AUTO_EDITED rows of the ACTIVE lists of the owners (Home card).
  findRestockRows(owners: OwnerAccess[]): Promise<ShoppingRowRecord[]>;
  findRowById(id: string): Promise<ShoppingRowRecord | undefined>;
  findRowsByLists(listIds: string[]): Promise<ShoppingRowRecord[]>;
  update(params: UpdateShoppingListParams): Promise<ShoppingListEntity>;
  updateRow(params: UpdateShoppingListRowParams): Promise<ShoppingRowRecord>;
};
// A row with what the views need from its item.
export interface ShoppingRowItem {
  categoryId?: string;
  // Spec 133: active brands, the latest price points and the brand bought last (the estimate follows FR 17).
  brands: BrandEntity[];
  description: string;
  // Spec 123: the stored forecast of the item (only when it is OK or has a waste ratio).
  forecast?: { dailyRate?: number; minDate?: Date; wasteRatio90d?: number };
  id: string;
  idealQuantity?: number;
  lastEntryBrandId?: string;
  minQuantity?: number;
  owner: OwnerAccess['owner'];
  ownerId: string;
  pricePoints: PricePoint[];
  quantity: number;
  unit: StockUnits;
}
export interface ShoppingRowRecord {
  item?: ShoppingRowItem;
  list: ShoppingListEntity;
  row: ShoppingListRowEntity;
}
// `undefined` = unchanged. Archiving moves the AUTO rows to the default list in the same transaction (FR 4).
// `undefined` = unchanged, `null` = clear.
export interface UpdateShoppingListParams {
  currency?: string;
  defaultFinanceCategoryId?: null | string;
  defaultMarketId?: null | string;
  id: string;
  isDefault?: boolean;
  name?: string;
  purchaseIntervalDays?: number;
  status?: StockCatalogStatus;
}
// `undefined` = unchanged, `null` = clear the estimate.
export interface UpdateShoppingListRowParams {
  description?: string;
  estimatedUnitPriceCents?: null | number;
  id: string;
  quantity?: number;
  unit?: StockUnits;
}
