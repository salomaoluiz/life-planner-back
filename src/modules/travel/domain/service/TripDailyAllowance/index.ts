import { TripDayState } from '@travel/domain/enum';
import { lineCategoryOf } from '@travel/domain/service/TripBudgetProgress';
import { tripDaysOf } from '@travel/domain/service/TripDayWindow';

// Spec 147 FR 8 to 17. Pure: BRL cents in, basis points out, divisions round down to the cent.
export interface DailyAllowance {
  allowance: {
    amount: number;
    leftToday: number;
    spentToday: number;
    usedBp: number;
  } | null;
  // The pace strip: one entry per day from the start to today.
  days: { date: string; spent: number }[];
  exhaustedBy: null | number;
  fallback: { averagePerDay?: number; spentToday: number } | null;
  outsideDaily: { categoryIds: string[]; spentToday: number };
  state: TripDayState;
}
export interface DailyLine {
  amount: number;
  categoryId: string;
  id: string;
  inDaily: boolean;
}
export interface DatedSpent {
  categoryId: null | string;
  date: string;
  spent: number;
  system: boolean;
}

const WARNING_BP = 8000;
const FULL_BP = 10_000;

export function computeDailyAllowance(input: {
  dated: DatedSpent[];
  daysLeft: number;
  endDate: string;
  lines: DailyLine[];
  otherAmount: null | number;
  otherInDaily: boolean;
  parents: Map<string, null | string>;
  planned: { categoryId: null | string; planned: number; system: boolean }[];
  startDate: string;
  today: string;
}): DailyAllowance {
  const { dated, lines, otherAmount, parents, today } = input;
  const lineCategories = new Set(lines.map((line) => line.categoryId));
  const othersDaily = input.otherInDaily && otherAmount !== null;
  function matchOf(categoryId: null | string, system: boolean): DailyLine | null {
    if (!categoryId || system) {
      return null;
    }

    const matched = lineCategoryOf(categoryId, lineCategories, parents);

    return lines.find((line) => line.categoryId === matched) ?? null;
  }
  function isDaily(categoryId: null | string, system: boolean): boolean {
    const line = matchOf(categoryId, system);

    return line ? line.inDaily : othersDaily;
  }
  const dailyAmount =
    lines.filter((line) => line.inDaily).reduce((sum, line) => sum + line.amount, 0) +
    (othersDaily ? (otherAmount as number) : 0);
  const hasDaily = lines.some((line) => line.inDaily) || othersDaily;
  const dailyRows = dated.filter((row) => isDaily(row.categoryId, row.system));
  function days(rows: DatedSpent[]) {
    const sums = new Map<string, number>();

    for (const row of rows) {
      if (row.date >= input.startDate && row.date <= today) {
        sums.set(row.date, (sums.get(row.date) ?? 0) + row.spent);
      }
    }

    return dayList(input.startDate, today).map((date) => ({ date, spent: sums.get(date) ?? 0 }));
  }
  function sumOf(rows: DatedSpent[], predicate: (row: DatedSpent) => boolean): number {
    return rows.filter(predicate).reduce((sum, row) => sum + row.spent, 0);
  }
  const outside = dated.filter((row) => row.date === today && !isDaily(row.categoryId, row.system));
  const outsideDaily = {
    categoryIds: [
      ...new Set(
        outside.flatMap((row) => {
          const line = matchOf(row.categoryId, row.system);

          return line && row.spent !== 0 ? [line.categoryId] : [];
        }),
      ),
    ],
    spentToday: outside.reduce((sum, row) => sum + row.spent, 0),
  };

  if (!hasDaily) {
    const elapsed = tripDaysOf(input.startDate, today);

    return {
      allowance: null,
      days: days(dated),
      exhaustedBy: null,
      fallback: {
        averagePerDay: Math.floor(
          sumOf(dated, (row) => row.date >= input.startDate && row.date <= today) / elapsed,
        ),
        spentToday: sumOf(dated, (row) => row.date === today),
      },
      outsideDaily: { categoryIds: [], spentToday: 0 },
      state: TripDayState.NO_DAILY,
    };
  }

  const plannedDaily = input.planned
    .filter((item) => isDaily(item.categoryId, item.system))
    .reduce((sum, item) => sum + item.planned, 0);
  const spentBefore = sumOf(dailyRows, (row) => row.date !== today);
  const spentToday = sumOf(dailyRows, (row) => row.date === today);
  const base = dailyAmount - spentBefore - plannedDaily;

  if (base <= 0) {
    return {
      allowance: null,
      days: days(dailyRows),
      exhaustedBy: base === 0 ? 0 : -base,
      fallback: { spentToday },
      outsideDaily,
      state: TripDayState.EXHAUSTED,
    };
  }

  const amount = Math.floor(base / input.daysLeft);
  const usedBp = usedBpOf(spentToday, amount);

  return {
    allowance: { amount, leftToday: amount - spentToday, spentToday, usedBp },
    days: days(dailyRows),
    exhaustedBy: null,
    fallback: null,
    outsideDaily,
    state: stateOf(spentToday, amount),
  };
}

// FR 19: what the budget gives per day of the trip.
export function perDayOf(input: {
  days: number;
  lines: { amount: number; inDaily: boolean }[];
  otherAmount: null | number;
  otherInDaily: boolean;
  totalAmount: number;
}): { daily: number; days: number; total: number } {
  const daily =
    input.lines.filter((line) => line.inDaily).reduce((sum, line) => sum + line.amount, 0) +
    (input.otherInDaily && input.otherAmount !== null ? input.otherAmount : 0);

  return {
    daily: Math.floor(daily / input.days),
    days: input.days,
    total: Math.floor(input.totalAmount / input.days),
  };
}

function dayList(from: string, to: string): string[] {
  const list: string[] = [];
  const end = Date.parse(to);

  for (let time = Date.parse(from); time <= end; time += 86_400_000) {
    list.push(new Date(time).toISOString().slice(0, 10));
  }

  return list;
}
// Exact in cents so a one-cent overshoot is OVER even though the rounded basis points say 100%.
function stateOf(spent: number, amount: number): TripDayState {
  if (spent <= 0) {
    return TripDayState.OK;
  }
  if (spent > amount) {
    return TripDayState.OVER;
  }

  return spent * FULL_BP >= amount * WARNING_BP ? TripDayState.WARNING : TripDayState.OK;
}

// A zero allowance has no share: any spend is over it (one basis point above full), no spend is 0.
function usedBpOf(spent: number, amount: number): number {
  if (amount === 0) {
    return spent > 0 ? FULL_BP + 1 : 0;
  }

  return Math.round((spent * FULL_BP) / amount);
}
