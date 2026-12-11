import {
  PackingCategoryRow,
  TripPackingItemEntity,
} from '@travel/domain/entity/TripPackingItemEntity';
import { PackingPresetKey } from '@travel/domain/service/PackingCategoryPresets';
import { categoryStyle, compareCategories } from '@travel/domain/service/PackingCategoryStyle';

// Spec 156 FR 22 and section 7: counts and the category cards in FR 7 order.
export interface PackingCategorySummary {
  key: string;
  name: string;
  packed: number;
  preset: null | PackingPresetKey;
  total: number;
}
export interface PackingCounts {
  packed: number;
  toBuy: number;
  total: number;
}
export interface PackingSummary {
  categories: PackingCategorySummary[];
  counts: PackingCounts;
}

export function comparePackingItems(a: TripPackingItemEntity, b: TripPackingItemEntity): number {
  return compareCategories(a, b) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
}
// The displayed text of a category is the most recent spelling of its key.
export function rowsFromItems(items: TripPackingItemEntity[]): PackingCategoryRow[] {
  const rows = new Map<string, { at: number } & PackingCategoryRow>();

  for (const item of items) {
    const row = rows.get(item.categoryKey) ?? {
      at: 0,
      category: item.category,
      categoryKey: item.categoryKey,
      packed: 0,
      toBuy: 0,
      total: 0,
    };

    row.total += 1;
    row.packed += item.packedAt ? 1 : 0;
    row.toBuy += item.toBuy ? 1 : 0;
    if (item.updatedAt.getTime() >= row.at) {
      row.at = item.updatedAt.getTime();
      row.category = item.category;
    }
    rows.set(item.categoryKey, row);
  }

  return [...rows.values()];
}
export function summarizeRows(rows: PackingCategoryRow[]): PackingSummary {
  return {
    categories: [...rows].sort(compareCategories).map((row) => ({
      key: row.categoryKey,
      name: row.category,
      packed: row.packed,
      preset: categoryStyle(row.categoryKey).preset,
      total: row.total,
    })),
    counts: {
      packed: rows.reduce((sum, row) => sum + row.packed, 0),
      toBuy: rows.reduce((sum, row) => sum + row.toBuy, 0),
      total: rows.reduce((sum, row) => sum + row.total, 0),
    },
  };
}
