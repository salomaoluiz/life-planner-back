import { TripPackingItemEntity } from '@travel/domain/entity/TripPackingItemEntity';
import { PackingTemplateItem } from '@travel/domain/entity/TripPackingTemplateEntity';

// Spec 156 FR 18: every item (packed or not) without traveler, packed or to-buy state; the same item for more than
// one traveler becomes ONE `perTraveler` item.
export function packingTemplateFromTrip(items: TripPackingItemEntity[]): PackingTemplateItem[] {
  const groups = new Map<string, { first: TripPackingItemEntity; travelers: Set<string> }>();

  for (const item of items) {
    const key = `${item.nameKey}|${item.categoryKey}`;
    const group = groups.get(key) ?? { first: item, travelers: new Set<string>() };

    if (item.travelerId) {
      group.travelers.add(item.travelerId);
    }
    groups.set(key, group);
  }

  return [...groups.values()].map(({ first, travelers }) => ({
    category: first.category,
    name: first.name,
    notes: first.notes,
    perTraveler: travelers.size > 1,
    quantity: first.quantity,
    quantityMax: first.quantityMax,
    quantityMode: first.quantityMode,
  }));
}
