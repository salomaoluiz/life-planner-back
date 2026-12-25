// Spec 186: the units a link may use (the stock module's units; the routine module never imports stock).
export type RoutineLinkUnit = 'kilogram' | 'liter' | 'unit';

// A stock item a routine task consumes when it is marked done; `position` orders the links of a task (0 to 4).
export interface RoutineTaskStockLink {
  itemId: string;
  position: number;
  quantity: number;
  unit: RoutineLinkUnit;
}

// The links in display order (the datasource already returns them sorted; writes and tests do not rely on it).
export function sortedLinks(links: RoutineTaskStockLink[]): RoutineTaskStockLink[] {
  return [...links].sort((a, b) => a.position - b.position);
}
