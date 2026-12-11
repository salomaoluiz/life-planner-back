import { NewPackingItem } from '@travel/domain/entity/TripPackingItemEntity';
import { PackingQuantityMode } from '@travel/domain/enum';
import { checklistTitleKey } from '@travel/domain/service/ChecklistTitleKey';

// Spec 156 FR 2 to 4 and 20: expands per-traveler items, skips duplicates and checks the limit for the whole batch.
export interface ApplyPackingExisting {
  categoryKey: string;
  nameKey: string;
  travelerId: null | string;
}
export interface ApplyPackingItem {
  category: string;
  name: string;
  notes?: null | string;
  perTraveler: boolean;
  quantity?: null | number;
  quantityMax?: null | number;
  quantityMode?: PackingQuantityMode;
  toBuy?: boolean;
}

export class PackingLimitError extends Error {
  constructor(
    readonly limit: number,
    readonly count: number,
  ) {
    super('The packing limit was reached');
  }
}

export function cleanText(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}
// `target` is where a non-perTraveler item goes (null = shared); a perTraveler item becomes one per traveler.
export function expandPackingApply(input: {
  existing: ApplyPackingExisting[];
  limit: number;
  target: null | string;
  templates: ApplyPackingItem[][];
  travelers: { id: string }[];
}): { skipped: number; toCreate: NewPackingItem[] } {
  const seen = new Set(input.existing.map(keyOf));
  const toCreate: NewPackingItem[] = [];
  let skipped = 0;

  for (const item of input.templates
    .flat()
    .flatMap((entry) => expandPackingItem(entry, input.travelers, input.target))) {
    if (seen.has(keyOf(item))) {
      skipped += 1;
    } else {
      seen.add(keyOf(item));
      toCreate.push(item);
    }
  }

  const count = input.existing.length + toCreate.length;

  if (count > input.limit) {
    throw new PackingLimitError(input.limit, count);
  }

  return { skipped, toCreate };
}
export function expandPackingItem(
  item: ApplyPackingItem,
  travelers: { id: string }[],
  target: null | string,
): NewPackingItem[] {
  const common = {
    category: cleanText(item.category),
    categoryKey: checklistTitleKey(item.category),
    name: cleanText(item.name),
    nameKey: checklistTitleKey(item.name),
    notes: item.notes ?? null,
    quantity: item.quantity ?? null,
    quantityMax: item.quantityMax ?? null,
    quantityMode: item.quantityMode ?? PackingQuantityMode.NONE,
    toBuy: item.toBuy ?? false,
  };

  return item.perTraveler
    ? travelers.map((traveler) => ({ ...common, travelerId: traveler.id }))
    : [{ ...common, travelerId: target }];
}

function keyOf(item: ApplyPackingExisting): string {
  return `${item.nameKey}|${item.categoryKey}|${item.travelerId ?? ''}`;
}
