import { AllocationLot, consumeOrder } from '@stock/domain/service/LotAllocation';
import {
  effectiveExpiration,
  ExpirationRules,
  lotStatus,
} from '@stock/domain/service/LotExpiration';
import { compareNullsLast } from '@stock/domain/service/NullsLast';
import { fromMilli, toMilli } from '@stock/domain/service/StockQuantity';

export interface RoutineConsumePlanResult {
  consumed: number;
  steps: { expired: boolean; lotId: string; quantity: number }[];
}

// Spec 186 (FR 11): what a routine mark takes out of one item. Valid lots first (open before closed, the 116/117 order inside
// each group), then the expired lots by oldest expiration. Takes `min(available, requested)` on integer thousandths: a routine
// mark is never refused for lack of stock.
export function plan(
  lots: AllocationLot[],
  requested: number,
  rules: ExpirationRules,
  today: Date,
): RoutineConsumePlanResult {
  const withStock = lots.filter((lot) => lot.quantity > 0);
  const expired = withStock.filter((lot) => lotStatus(lot, rules, today) === 'EXPIRED');
  const valid = withStock.filter((lot) => !expired.includes(lot));
  const expiredOrder = [...expired].sort(
    (a, b) =>
      compareNullsLast(
        effectiveExpiration(a, rules.openedShelfLifeDays)?.getTime(),
        effectiveExpiration(b, rules.openedShelfLifeDays)?.getTime(),
      ) || a.id.localeCompare(b.id),
  );
  const ordered = [
    ...consumeOrder(valid, rules.openedShelfLifeDays).map((lot) => ({ expired: false, lot })),
    ...expiredOrder.map((lot) => ({ expired: true, lot })),
  ];
  let missing = toMilli(requested);
  const steps: RoutineConsumePlanResult['steps'] = [];

  for (const { expired: isExpired, lot } of ordered) {
    if (missing <= 0) {
      break;
    }

    const taken = Math.min(missing, toMilli(lot.quantity));

    steps.push({ expired: isExpired, lotId: lot.id, quantity: fromMilli(taken) });
    missing -= taken;
  }

  return { consumed: fromMilli(toMilli(requested) - Math.max(missing, 0)), steps };
}
