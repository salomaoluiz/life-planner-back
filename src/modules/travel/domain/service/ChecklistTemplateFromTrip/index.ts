import { TripChecklistGroup } from '@travel/domain/enum';

// Spec 155 FR 13: the checklist of a trip as template items. The same normalized title and group for more than one
// traveler becomes ONE `perTraveler` item; responsible and done are not copied.
export interface TemplateFromTripItem {
  daysBefore: null | number;
  group: TripChecklistGroup;
  notes: null | string;
  perTraveler: boolean;
  title: string;
}

interface TripItem {
  daysBefore: null | number;
  group: TripChecklistGroup;
  notes: null | string;
  title: string;
  titleKey: string;
  travelerId: null | string;
}

export function templateFromTrip(items: TripItem[]): TemplateFromTripItem[] {
  const merged = new Map<string, { count: number; first: TripItem; travelers: Set<string> }>();

  for (const item of items) {
    const key = `${item.titleKey}|${item.group}`;
    const entry = merged.get(key) ?? { count: 0, first: item, travelers: new Set<string>() };

    entry.count += 1;
    if (item.travelerId) {
      entry.travelers.add(item.travelerId);
    }
    merged.set(key, entry);
  }

  return [...merged.values()].map(({ first, travelers }) => ({
    daysBefore: first.daysBefore,
    group: first.group,
    notes: first.notes,
    perTraveler: travelers.size > 1,
    title: first.title,
  }));
}
