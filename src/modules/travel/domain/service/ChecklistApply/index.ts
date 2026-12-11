import { TripChecklistGroup } from '@travel/domain/enum';
import { checklistTitleKey } from '@travel/domain/service/ChecklistTitleKey';

// Spec 155 FR 3, 4, 15: expands per-traveler items, skips duplicates and checks the limit for the whole batch.
export interface ApplyExisting {
  group: TripChecklistGroup;
  titleKey: string;
  travelerId: null | string;
}
export interface ApplyNewItem {
  daysBefore: null | number;
  group: TripChecklistGroup;
  notes: null | string;
  title: string;
  titleKey: string;
  travelerId: null | string;
}
export interface ApplyTemplateItem {
  daysBefore?: null | number;
  group: TripChecklistGroup;
  notes?: null | string;
  perTraveler: boolean;
  title: string;
}

export class ChecklistLimitError extends Error {
  constructor(
    readonly limit: number,
    readonly count: number,
  ) {
    super('The checklist limit was reached');
  }
}

export function expandApply(input: {
  existing: ApplyExisting[];
  limit: number;
  templates: ApplyTemplateItem[][];
  travelers: { id: string }[];
}): { skipped: number; toCreate: ApplyNewItem[] } {
  const seen = new Set(input.existing.map(keyOf));
  const toCreate: ApplyNewItem[] = [];
  let skipped = 0;

  for (const item of input.templates
    .flat()
    .flatMap((entry) => expandItems(entry, input.travelers))) {
    if (seen.has(keyOf(item))) {
      skipped += 1;
    } else {
      seen.add(keyOf(item));
      toCreate.push(item);
    }
  }

  const count = input.existing.length + toCreate.length;

  if (count > input.limit) {
    throw new ChecklistLimitError(input.limit, count);
  }

  return { skipped, toCreate };
}
export function expandItems(item: ApplyTemplateItem, travelers: { id: string }[]): ApplyNewItem[] {
  const common = {
    daysBefore: item.daysBefore ?? null,
    group: item.group,
    notes: item.notes ?? null,
    title: item.title.trim().replace(/\s+/g, ' '),
    titleKey: checklistTitleKey(item.title),
  };

  return item.perTraveler
    ? travelers.map((traveler) => ({ ...common, travelerId: traveler.id }))
    : [{ ...common, travelerId: null }];
}

function keyOf(item: ApplyExisting): string {
  return `${item.titleKey}|${item.group}|${item.travelerId ?? ''}`;
}
