import { ROUTINE_STOCK_LOW_TIMES } from '@routine/domain/enum';

export interface RoutineStockStateInput {
  item: { minQuantity?: null | number; quantity: number; unit: string };
  linkQuantity: number;
  linkUnit: string;
}
export interface RoutineStockStateResult {
  state: RoutineStockStateValue;
  timesLeft: number;
}
export type RoutineStockStateValue = 'LOW' | 'OK' | 'OUT' | 'PAUSED';

const MILLI = 1000;

function toMilli(quantity: number): number {
  return Math.round(quantity * MILLI);
}

// Spec 186 (FR 17): the state of one link. `timesLeft` counts on integer thousandths, so 0.6 / 0.2 is exactly 3.
// PAUSED: the item unit changed after the link was saved. OUT wins over LOW; a minimum of 0 or none never triggers by itself.
export function stockState(input: RoutineStockStateInput): RoutineStockStateResult {
  const { item, linkQuantity, linkUnit } = input;

  if (linkUnit !== item.unit) {
    return { state: 'PAUSED', timesLeft: 0 };
  }

  const available = toMilli(item.quantity);
  const needed = toMilli(linkQuantity);
  const timesLeft = needed > 0 && available > 0 ? Math.floor(available / needed) : 0;

  if (item.quantity <= 0) {
    return { state: 'OUT', timesLeft: 0 };
  }

  const minimum = item.minQuantity ?? 0;

  if ((minimum > 0 && item.quantity <= minimum) || timesLeft < ROUTINE_STOCK_LOW_TIMES) {
    return { state: 'LOW', timesLeft };
  }

  return { state: 'OK', timesLeft };
}
