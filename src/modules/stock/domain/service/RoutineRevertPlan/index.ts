import { fromMilli, toMilli } from '@stock/domain/service/StockQuantity';

export interface RoutineRevertPlanResult {
  lotUpdates: { id: string; quantity: number }[];
  restored: { lotId: string; quantity: number }[];
}

// Spec 186 (FR 14/15): puts back what the gesture took, lot by lot. No "later movement" rule and no time window: the mark
// can be undone whenever. A lot that is gone is skipped (its movements went with it); a lot used by several movements is
// updated once.
export function plan(
  movements: { lotId: string; quantity: number }[],
  lots: { id: string; quantity: number }[],
): RoutineRevertPlanResult {
  const byLot = new Map(lots.map((lot) => [lot.id, toMilli(lot.quantity)]));
  const restored: RoutineRevertPlanResult['restored'] = [];
  const touched = new Set<string>();

  for (const movement of movements) {
    const current = byLot.get(movement.lotId);

    if (current === undefined) {
      continue;
    }

    const amount = Math.abs(toMilli(movement.quantity));

    byLot.set(movement.lotId, current + amount);
    touched.add(movement.lotId);
    restored.push({ lotId: movement.lotId, quantity: fromMilli(amount) });
  }

  return {
    lotUpdates: [...touched].map((id) => ({ id, quantity: fromMilli(byLot.get(id) as number) })),
    restored,
  };
}
