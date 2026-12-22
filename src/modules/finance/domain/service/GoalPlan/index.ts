import { addMonths } from '@finance/domain/service/FinancingSchedule';
import { monthsLeftBetween, perMonthOf } from '@shared/domain/service/SavingsMath';

export type GoalItemAction = 'COMPLETE' | 'CREATE' | 'DELETE' | 'KEEP' | 'REOPEN' | 'UPDATE';
export type GoalItemStatus = 'DISCARDED' | 'OPEN' | 'RECORDED';
export type GoalState = 'AHEAD' | 'BEHIND' | 'DONE' | 'NO_SOURCE' | 'ON_TRACK' | 'OVERDUE';
export interface ItemActionInput {
  archived?: boolean;
  itemStatus?: GoalItemStatus | null;
  left: number;
  state: GoalState;
}
export interface NeededInput {
  // `YYYY-MM`
  deadlineMonth: string;
  month: string;
  // Saved at the end of the previous month (at creation: now), cents.
  savedAtStart: number;
  target: number;
}
export interface PlanInput {
  deadlineMonth: string;
  fromMonth: string;
  saved: number;
  target: number;
}
export interface PlanRow {
  amount: number;
  month: string;
  savedAfter: number;
}
export interface StateInput {
  currentMonth: string;
  deadlineMonth: string;
  left: number;
  needed: number;
  // The previous month of the goal (when the goal existed at its start); null otherwise.
  previousMonth?: { cameIn: number; needed: number } | null;
  saved: number;
  sourcesCount: number;
  target: number;
}

// Spec 168 FR 9: the amount of month `m`, fixed on day 1 (or at creation) and stored on the month row.
export function neededOf(input: NeededInput): number {
  return perMonthOf(
    Math.max(0, input.target - input.savedAtStart),
    monthsLeftBetween(input.month, input.deadlineMonth),
  );
}
// Spec 168 FR 10: what is still to save this month.
export function leftOf(needed: number, cameIn: number): number {
  return Math.max(0, needed - cameIn);
}
// Spec 168 FR 11: from the current month to the deadline, each month saving exactly its amount.
export function planRows(input: PlanInput): PlanRow[] {
  if (input.saved >= input.target || input.fromMonth > input.deadlineMonth) {
    return [];
  }

  const rows: PlanRow[] = [];
  let saved = input.saved;
  let month = input.fromMonth;

  while (month <= input.deadlineMonth) {
    const amount = neededOf({
      deadlineMonth: input.deadlineMonth,
      month,
      savedAtStart: saved,
      target: input.target,
    });

    saved += amount;
    rows.push({ amount, month, savedAfter: saved });
    month = addMonths(month, 1);
  }

  return rows;
}
// Spec 168 FR 12, in this order: DONE, OVERDUE, NO_SOURCE, AHEAD, BEHIND, ON_TRACK.
export function stateOf(input: StateInput): GoalState {
  if (input.saved >= input.target) {
    return 'DONE';
  }
  if (input.currentMonth > input.deadlineMonth) {
    return 'OVERDUE';
  }
  if (input.sourcesCount === 0) {
    return 'NO_SOURCE';
  }
  if (
    (input.left === 0 && input.needed > 0) ||
    (input.needed === 0 && input.saved < input.target)
  ) {
    return 'AHEAD';
  }
  if (input.previousMonth && input.previousMonth.cameIn < input.previousMonth.needed) {
    return 'BEHIND';
  }

  return 'ON_TRACK';
}
// A short month uses its last day. `month` is `YYYY-MM`.
export function itemDateOf(month: string, itemDay: number): string {
  const [year, mon] = month.split('-').map(Number);
  const last = new Date(Date.UTC(year, mon, 0)).getUTCDate();

  return `${month}-${String(Math.min(itemDay, last)).padStart(2, '0')}`;
}
// Spec 168 FR 17: what the recalculation does with the item of the current month.
export function nextItemAction(input: ItemActionInput): GoalItemAction {
  const status = input.itemStatus ?? null;
  const inactive =
    input.archived === true || ['DONE', 'NO_SOURCE', 'OVERDUE'].includes(input.state);

  if (inactive) {
    return status === 'OPEN' ? 'DELETE' : 'KEEP';
  }
  if (status === 'DISCARDED') {
    return 'KEEP';
  }
  if (input.left > 0) {
    if (status === null) {
      return 'CREATE';
    }

    return status === 'OPEN' ? 'UPDATE' : 'REOPEN';
  }

  return status === 'OPEN' ? 'COMPLETE' : 'KEEP';
}
