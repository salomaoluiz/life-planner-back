import { PackingQuantityMode } from '@travel/domain/enum';

export interface NewPackingItem {
  category: string;
  categoryKey: string;
  name: string;
  nameKey: string;
  notes: null | string;
  quantity: null | number;
  quantityMax: null | number;
  quantityMode: PackingQuantityMode;
  toBuy: boolean;
  travelerId: null | string;
}
export interface PackingItemChanges {
  category?: string;
  categoryKey?: string;
  name?: string;
  nameKey?: string;
  notes?: null | string;
  quantity?: null | number;
  quantityMax?: null | number;
  quantityMode?: PackingQuantityMode;
  toBuy?: boolean;
  travelerId?: null | string;
}
// One grouped row per category (spec 156 `summary=true`).
export interface PackingCategoryRow {
  category: string;
  categoryKey: string;
  packed: number;
  toBuy: number;
  total: number;
}
// Whose items a repack clears: undefined = every item, null = the shared ones, an id = that traveler's.
export type PackingScope = null | string | undefined;
export interface TripPackingItemEntity extends NewPackingItem {
  createdAt: Date;
  createdBy: null | string;
  id: string;
  packedAt: Date | null;
  packedBy: null | string;
  tripId: string;
  updatedAt: Date;
}
