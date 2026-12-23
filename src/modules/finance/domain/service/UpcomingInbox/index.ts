import { FinanceInboxKind } from '@finance/domain/enum';
import { addMonths } from '@finance/domain/service/FinancingSchedule';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export interface OriginInfo {
  color: null | string;
  estimated: boolean;
  icon: null | string;
  name: null | string;
  originId: string;
  ownerId: string;
  source: UpcomingSource;
}
export interface UpcomingCurrent {
  inboxItemId: null | string;
  // `YYYY-MM`, the current month of the request.
  month: string;
  state: UpcomingCurrentState;
}
export type UpcomingCurrentState = 'DISCARDED' | 'NONE' | 'OPEN' | 'RECORDED';
export type UpcomingSource = 'FINANCING' | 'GOAL' | 'REINVESTMENT';
// Spec 172: a "To record" item that does not exist yet. Computed on every read, never stored.
export interface UpcomingItem {
  accountId: null | string;
  amount: number;
  assetId: null | string;
  categoryId: null | string;
  // `YYYY-MM-DD`
  date: string;
  description: string;
  estimated: boolean;
  financing?: { amortization: number; fees: number; interest: number };
  // `EXPENSE` (financing, reinvestment), `TRANSFER` or `CONTRIBUTION` (goal).
  key: string;
  kind: FinanceInboxKind;
  // `YYYY-MM`
  month: string;
  originId: string;
  owner: OwnerType;
  ownerId: string;
  source: UpcomingSource;
  toAccountId: null | string;
}
export interface UpcomingMonthTotal {
  amount: number;
  bySource: Record<UpcomingSource, number>;
  count: number;
  month: string;
}
export interface UpcomingNext {
  amount: number;
  date: string;
  key: string;
}
export interface UpcomingOrigin extends OriginInfo {
  amount: number;
  count: number;
  current: UpcomingCurrent;
  firstMonth: null | string;
  lastMonth: null | string;
  next: null | UpcomingNext;
}
export interface UpcomingTotals {
  amount: number;
  byMonth: UpcomingMonthTotal[];
  bySource: Record<UpcomingSource, number>;
  count: number;
}

export const UPCOMING_SOURCES: UpcomingSource[] = ['FINANCING', 'GOAL', 'REINVESTMENT'];
export const DEFAULT_UPCOMING_MONTHS = 12;

export function emptyBySource(): Record<UpcomingSource, number> {
  return { FINANCING: 0, GOAL: 0, REINVESTMENT: 0 };
}
// Spec 172 FR 17: the origin of the item, `{SOURCE}:{originId}`.
export function originKey(source: UpcomingSource, originId: string): string {
  return `${source}:${originId}`;
}
// Spec 172: `"{SOURCE}:{originId}:{YYYY-MM}"`, the id of an item that has no row.
export function upcomingKey(source: UpcomingSource, originId: string, month: string): string {
  return `${originKey(source, originId)}:${month}`;
}
// FR 1: the months after the current one, `c+1 .. c+months` (`months` clamped to 1..12).
export function clampMonths(months: number): number {
  if (!Number.isFinite(months)) {
    return DEFAULT_UPCOMING_MONTHS;
  }

  return Math.min(12, Math.max(1, Math.trunc(months)));
}
export function horizonMonths(today: string, months: number = DEFAULT_UPCOMING_MONTHS): string[] {
  const current = today.slice(0, 7);
  const length = clampMonths(months);

  return Array.from({ length }, (_, index) => addMonths(current, index + 1));
}
export function isInHorizon(month: string, horizon: string[]): boolean {
  return horizon.includes(month);
}
// Items ordered by date, then source, then origin (the order of the API).
export function sortItems(items: UpcomingItem[]): UpcomingItem[] {
  return [...items].sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      a.source.localeCompare(b.source) ||
      a.originId.localeCompare(b.originId),
  );
}
// Origins with at least one upcoming item OR an open real item; the others have nothing to show.
export function buildOrigins(
  items: UpcomingItem[],
  origins: OriginInfo[],
  currentStates: ReadonlyMap<string, UpcomingCurrent>,
  currentMonth: string,
): UpcomingOrigin[] {
  const sorted = sortItems(items);
  const result: UpcomingOrigin[] = [];

  for (const origin of origins) {
    const own = sorted.filter(
      (item) => item.source === origin.source && item.originId === origin.originId,
    );
    const current = currentStates.get(originKey(origin.source, origin.originId)) ?? {
      inboxItemId: null,
      month: currentMonth,
      state: 'NONE',
    };

    if (own.length === 0 && current.state !== 'OPEN') {
      continue;
    }

    const first = own[0];
    const last = own[own.length - 1];

    result.push({
      ...origin,
      amount: own.reduce((sum, item) => sum + item.amount, 0),
      count: own.length,
      current,
      firstMonth: first?.month ?? null,
      lastMonth: last?.month ?? null,
      next: first ? { amount: first.amount, date: first.date, key: first.key } : null,
    });
  }

  return result.sort(
    (a, b) =>
      (a.next?.date ?? '9999').localeCompare(b.next?.date ?? '9999') ||
      a.source.localeCompare(b.source) ||
      a.originId.localeCompare(b.originId),
  );
}
export function buildTotals(items: UpcomingItem[]): UpcomingTotals {
  const bySource = emptyBySource();
  const months = new Map<string, UpcomingMonthTotal>();

  for (const item of items) {
    bySource[item.source] += item.amount;

    const month = months.get(item.month) ?? {
      amount: 0,
      bySource: emptyBySource(),
      count: 0,
      month: item.month,
    };

    month.amount += item.amount;
    month.count += 1;
    month.bySource[item.source] += item.amount;
    months.set(item.month, month);
  }

  return {
    amount: items.reduce((sum, item) => sum + item.amount, 0),
    byMonth: [...months.values()].sort((a, b) => a.month.localeCompare(b.month)),
    bySource,
    count: items.length,
  };
}
