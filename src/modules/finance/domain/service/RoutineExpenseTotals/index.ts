import { RoutineForeignRow, RoutineTotalsBucket } from '@finance/domain/entity/RoutineLink';

export interface RoutineLast12Totals {
  approx: boolean;
  average: number;
  byMonth: { month: string; total: number }[];
  byTask: { taskId: null | string; total: number }[];
  missingRate: number;
  total: number;
}
export interface RoutineMonthTotals {
  approx: boolean;
  count: number;
  missingRate: number;
  month: string;
  // Only for the current month: what the series and cards still owe (never in `total`).
  planned?: number;
  plannedCount?: number;
  total: number;
}
export interface RoutineStockGroup {
  currency: string;
  month: string;
  noValueCount: number;
  valueCents: number;
}
export interface RoutineStockInput {
  currentMonth: string;
  groups: RoutineStockGroup[];
  month: string;
  rateOf: (currency: string, month: string) => null | number;
}
export interface RoutineStockTotals {
  approx: boolean;
  last12: number;
  missingRate: number;
  month: number;
  // Withdrawals without a value in the selected month only.
  noValueCount: number;
}
export interface RoutineTotalsInput {
  buckets: RoutineTotalsBucket[];
  currentMonth: string;
  foreign: RoutineForeignRow[];
  month: string;
  rateOf: (currency: string, date: string) => null | number;
}

const BRL = 'BRL';
const WINDOW = 12;

// Rounds half up on the absolute value and keeps the sign: -4000 * 1.5 = -6000.
export function convert(signed: number, rate: number): number {
  const cents = Math.floor(Math.abs(signed) * rate + 0.5);

  return signed < 0 ? -cents : cents;
}
export function shiftMonth(month: string, delta: number): string {
  const [year, number] = month.split('-').map(Number);
  const index = year * 12 + (number - 1) + delta;

  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
}

function halfUp(value: number): number {
  return Math.floor(value + 0.5);
}
// The 12 months ending at `current`, oldest first.
export function lastMonths(current: string): string[] {
  return Array.from({ length: WINDOW }, (_, index) => shiftMonth(current, index - (WINDOW - 1)));
}

function compareTasks(a: { taskId: null | string }, b: { taskId: null | string }): number {
  if ((a.taskId === null) !== (b.taskId === null)) {
    return a.taskId === null ? 1 : -1;
  }

  return (a.taskId ?? '').localeCompare(b.taskId ?? '');
}

// Spec 187 FR 14-15. Only rows that happened add to the totals; the planned ones of the current month are shown apart.
export function compose(input: RoutineTotalsInput): {
  last12: RoutineLast12Totals;
  month: RoutineMonthTotals;
} {
  const window = lastMonths(input.currentMonth);
  const inWindow = new Set(window);
  const isCurrent = input.month === input.currentMonth;
  const byMonth = new Map<string, number>(window.map((month) => [month, 0]));
  const byTask = new Map<null | string, number>();
  const missing = { last12: 0, month: 0 };
  const converted = { last12: false, month: false };
  const month = { count: 0, planned: 0, plannedCount: 0, total: 0 };
  let last12Total = 0;

  function addHappened(row: { month: string; signed: number; taskId: null | string }): void {
    last12Total += row.signed;
    byMonth.set(row.month, (byMonth.get(row.month) ?? 0) + row.signed);
    byTask.set(row.taskId, (byTask.get(row.taskId) ?? 0) + row.signed);
  }

  for (const bucket of input.buckets) {
    if (bucket.month === input.month) {
      if (bucket.happened) {
        month.total += bucket.signed;
        month.count += bucket.count;
      } else if (isCurrent) {
        month.planned += bucket.signed;
        month.plannedCount += bucket.count;
      }
    }
    if (bucket.happened && inWindow.has(bucket.month)) {
      addHappened(bucket);
    }
  }

  for (const row of input.foreign) {
    const inMonth = row.month === input.month;
    const countsInMonth = inMonth && (row.happened || (isCurrent && row.planned));
    const countsInWindow = row.happened && inWindow.has(row.month);

    if (!countsInMonth && !countsInWindow) {
      continue;
    }

    const rate = input.rateOf(row.currency, row.date);

    if (rate === null) {
      missing.month += countsInMonth ? 1 : 0;
      missing.last12 += countsInWindow ? 1 : 0;
      continue;
    }

    const brl = convert(row.signed, rate);

    if (countsInMonth) {
      converted.month = true;
      if (row.happened) {
        month.total += brl;
        month.count += 1;
      } else {
        month.planned += brl;
        month.plannedCount += 1;
      }
    }
    if (countsInWindow) {
      converted.last12 = true;
      addHappened({ month: row.month, signed: brl, taskId: row.taskId });
    }
  }

  return {
    last12: {
      approx: converted.last12,
      average: halfUp(last12Total / WINDOW),
      byMonth: window.map((key) => ({ month: key, total: byMonth.get(key) ?? 0 })),
      byTask: [...byTask.entries()]
        .map(([taskId, total]) => ({ taskId, total }))
        .filter((entry) => entry.total !== 0)
        .sort((a, b) => b.total - a.total || compareTasks(a, b)),
      missingRate: missing.last12,
      total: last12Total,
    },
    month: {
      approx: converted.month,
      count: month.count,
      missingRate: missing.month,
      month: input.month,
      ...(isCurrent ? { planned: month.planned, plannedCount: month.plannedCount } : {}),
      total: month.total,
    },
  };
}

// The stock withdrawals of the routine: BRL as is, other currencies by the rate of their month, left out without one.
export function composeStock(input: RoutineStockInput): RoutineStockTotals {
  const inWindow = new Set(lastMonths(input.currentMonth));
  let approx = false;
  let last12 = 0;
  let missingRate = 0;
  let month = 0;
  let noValueCount = 0;

  for (const group of input.groups) {
    const inMonth = group.month === input.month;
    const inLast12 = inWindow.has(group.month);

    if (inMonth) {
      noValueCount += group.noValueCount;
    }
    if (!inMonth && !inLast12) {
      continue;
    }

    let cents = group.valueCents;

    if (group.currency !== BRL) {
      const rate = input.rateOf(group.currency, group.month);

      if (rate === null) {
        missingRate += 1;
        continue;
      }

      cents = convert(group.valueCents, rate);
      approx = true;
    }

    month += inMonth ? cents : 0;
    last12 += inLast12 ? cents : 0;
  }

  return { approx, last12, missingRate, month, noValueCount };
}
