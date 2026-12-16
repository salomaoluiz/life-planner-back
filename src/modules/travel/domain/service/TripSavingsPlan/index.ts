import { TripSavingsGoalState } from '@travel/domain/enum';

// Spec 161 FR 8-17, 27: every arithmetic rule of the savings goal. Pure: all inputs are BRL cents and `YYYY-MM-DD`.
export interface SavingsSourceValue {
  cap: null | number;
  rateMissing: boolean;
  value: number;
}
// The figures of one day: the paid trip expense up to it and the value of every source on it.
export interface SavingsSnapshot {
  alreadyPaid: number;
  sources: SavingsSourceValue[];
}
export interface TripSavingsPlanInput {
  // The result day of a FINISHED goal (the deadline).
  atDeadline: null | SavingsSnapshot;
  // `YYYY-MM-DD` of the goal creation (client calendar).
  createdOn: string;
  deadline: string;
  inflowsThisMonth: number;
  // The end of the month before the previous one: the start of the previous month. Null in the first month.
  monthBefore: null | SavingsSnapshot;
  now: SavingsSnapshot;
  // The end of the previous month. Null in the first month.
  previousMonth: null | SavingsSnapshot;
  target: number;
  today: string;
  transferAmount: null | number;
  tripStartDate: string;
}
export interface TripSavingsPlanResult {
  alreadyPaid: number;
  counted: number[];
  left: number;
  monthsLeft: number;
  percentBp: number;
  perMonth: number;
  previousMonth: { needed: number; saved: number } | null;
  result: { alreadyPaid: number; percentBp: number; saved: number; total: number } | null;
  saved: number;
  state: TripSavingsGoalState;
  thisMonth: null | number;
  transferBelowNeed: boolean;
}

const CENTS_PER_REAL = 100;

// Negative values count 0, then the cap.
export function countedValue(source: SavingsSourceValue): number {
  const value = source.rateMissing ? 0 : Math.max(0, source.value);

  return source.cap === null ? value : Math.min(value, source.cap);
}
// The months from the month of `from` to the month of `deadline`, both included; at least 1.
export function monthsLeftBetween(from: string, deadline: string): number {
  const months =
    (Number(deadline.slice(0, 4)) - Number(from.slice(0, 4))) * 12 +
    Number(deadline.slice(5, 7)) -
    Number(from.slice(5, 7)) +
    1;

  return Math.max(1, months);
}
// Rounded UP to whole reais.
export function computeTripSavingsPlan(input: TripSavingsPlanInput): TripSavingsPlanResult {
  const { target } = input;

  if (input.today >= input.tripStartDate) {
    const at = input.atDeadline ?? input.now;
    const { saved } = savedOf(at);
    const total = at.alreadyPaid + saved;

    return {
      alreadyPaid: input.now.alreadyPaid,
      counted: savedOf(input.now).counted,
      left: 0,
      monthsLeft: 0,
      percentBp: percentBpOf(total, target),
      perMonth: 0,
      previousMonth: null,
      result: {
        alreadyPaid: at.alreadyPaid,
        percentBp: percentBpOf(total, target),
        saved,
        total,
      },
      saved: savedOf(input.now).saved,
      state: TripSavingsGoalState.FINISHED,
      thisMonth: null,
      transferBelowNeed: false,
    };
  }

  const { counted, saved } = savedOf(input.now);
  const total = input.now.alreadyPaid + saved;
  const left = Math.max(0, target - total);
  const monthsLeft = monthsLeftBetween(input.today, input.deadline);
  const perMonth = perMonthOf(left, monthsLeft);
  const planOnly = input.now.sources.length === 0;
  const base = {
    alreadyPaid: input.now.alreadyPaid,
    counted,
    left,
    monthsLeft,
    percentBp: percentBpOf(total, target),
    perMonth,
    result: null,
    saved,
    thisMonth: planOnly ? null : input.inflowsThisMonth,
  };

  if (total >= target) {
    return {
      ...base,
      perMonth: 0,
      previousMonth: null,
      state: TripSavingsGoalState.DONE,
      transferBelowNeed: false,
    };
  }

  const transferBelowNeed = input.transferAmount !== null && input.transferAmount < perMonth;

  if (planOnly) {
    return {
      ...base,
      previousMonth: null,
      state: TripSavingsGoalState.PLAN_ONLY,
      transferBelowNeed,
    };
  }

  const previous = behindOf(input);

  return {
    ...base,
    previousMonth: previous?.view ?? null,
    state: previous?.behind ? TripSavingsGoalState.BEHIND : TripSavingsGoalState.ON_TRACK,
    transferBelowNeed,
  };
}
export function percentBpOf(total: number, target: number): number {
  return target <= 0 ? 0 : Math.round((total * 10000) / target);
}
export function perMonthOf(left: number, monthsLeft: number): number {
  return left <= 0 ? 0 : Math.ceil(left / monthsLeft / CENTS_PER_REAL) * CENTS_PER_REAL;
}

function previousMonthStart(today: string): string {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  const previous = month === 1 ? { month: 12, year: year - 1 } : { month: month - 1, year };

  return `${String(previous.year).padStart(4, '0')}-${String(previous.month).padStart(2, '0')}-01`;
}
function savedOf(snapshot: SavingsSnapshot): { counted: number[]; saved: number } {
  const counted = snapshot.sources.map(countedValue);

  return { counted, saved: counted.reduce((sum, value) => sum + value, 0) };
}

// FR 13: the previous calendar month ended below the amount that applied at its start. Never in the first month.
function behindOf(
  input: TripSavingsPlanInput,
): { behind: boolean; view: { needed: number; saved: number } } | null {
  if (
    !input.previousMonth ||
    !input.monthBefore ||
    input.createdOn.slice(0, 7) >= input.today.slice(0, 7)
  ) {
    return null;
  }

  const start = savedOf(input.monthBefore);
  const end = savedOf(input.previousMonth);
  const startTotal = input.monthBefore.alreadyPaid + start.saved;
  const endTotal = input.previousMonth.alreadyPaid + end.saved;
  const startMonth = previousMonthStart(input.today);
  const needed = perMonthOf(
    Math.max(0, input.target - startTotal),
    monthsLeftBetween(startMonth, input.deadline),
  );
  const saved = Math.max(0, endTotal - startTotal);

  if (input.deadline < startMonth || needed === 0) {
    return null;
  }

  return { behind: saved < needed, view: { needed, saved } };
}
