import { OwnerAccess } from '@stock/domain/entity/OwnerAccess';
import { NewBrandParams } from '@stock/domain/repository/IStockRepository';
import { PricePoint } from '@stock/domain/service/BrandPrices';
import { GroupCandidate } from '@stock/domain/service/GroupSuggestion';

// `undefined` = unchanged, `null` = clear.
export interface GroupCandidates {
  items: GroupCandidate[];
  // Pairs of item ids the similarity query linked (spec 133 FR 31).
  pairs: [string, string][];
}
export type IStockBrandRepository = {
  countLots(brandId: string): Promise<number>;
  // The brand is created with its barcode in the item's owner.
  create(itemId: string, params: NewBrandParams): Promise<void>;
  delete(brandId: string): Promise<void>;
  dismissGroup(access: OwnerAccess, key: string): Promise<void>;
  findDismissedKeys(access: OwnerAccess): Promise<string[]>;
  // One statement per owner: the active items and the similar pairs among them (same owner, same unit).
  findGroupCandidates(access: OwnerAccess): Promise<GroupCandidates>;
  // Last purchase date of each brand of the item (null when never bought), from the price history.
  findLastPurchaseDates(itemId: string): Promise<Map<string, Date>>;
  // Spec 133 NFR: the price points of the items' brands since `since`, one grouped read.
  findPricePoints(itemIds: string[], since: Date): Promise<PricePoint[]>;
  // The stable key of a group of items (hash of the sorted ids).
  groupKey(itemIds: string[]): Promise<string>;
  // ONE transaction, items locked in id order; the source items are deleted.
  merge(params: MergeItemsParams): Promise<void>;
  // ONE transaction; returns the id of the new item.
  split(params: SplitBrandParams): Promise<string>;
  update(brandId: string, params: UpdateBrandParams): Promise<void>;
};
export interface MergeItemsParams {
  idealQuantity?: null | number;
  minQuantity?: null | number;
  name?: string;
  sourceItemIds: string[];
  targetItemId: string;
}
export interface SplitBrandParams {
  brandId: string;
  itemId: string;
  name?: string;
}
export interface UpdateBrandParams {
  addBarcodes?: string[];
  archived?: boolean;
  description?: null | string;
  estimatedUnitPriceCents?: null | number;
  name?: string;
  notes?: null | string;
  removeBarcodes?: string[];
}
