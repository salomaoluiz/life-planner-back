import FinancingEntity from '@finance/domain/entity/FinancingEntity';
import GoalEntity from '@finance/domain/entity/GoalEntity';
import InvestmentReinvestmentSettingsEntity from '@finance/domain/entity/InvestmentReinvestmentSettingsEntity';
import { FinanceInboxKind } from '@finance/domain/enum';
import { FinancingLocale, installmentDescription } from '@finance/domain/service/FinancingMessages';
import {
  addMonths,
  FinancingSchedule,
  paymentDateOf,
} from '@finance/domain/service/FinancingSchedule';
import { goalItemDescription, GoalLocale } from '@finance/domain/service/GoalMessages';
import { GoalState, itemDateOf, planRows } from '@finance/domain/service/GoalPlan';
import { RecurrenceFrequency } from '@finance/domain/service/RecurrenceInterval';
import { occurrencesBetween } from '@finance/domain/service/RecurrenceSchedule';
import {
  ceil50,
  lastDayOfMonth,
  reinvestmentDescription,
} from '@finance/domain/service/ReinvestmentMath';
import { UpcomingItem, upcomingKey } from '@finance/domain/service/UpcomingInbox';

export interface FinancingUpcomingInput {
  currentMonth: string;
  financing: FinancingEntity;
  horizon: string[];
  locale: FinancingLocale;
  schedule: FinancingSchedule;
}
export interface GoalDestination {
  assetId: null | string;
  kind: FinanceInboxKind;
  toAccountId: null | string;
}
export interface GoalUpcomingInput {
  // The goal's first source (`destinationOf`), null without a source.
  destination: GoalDestination | null;
  goal: GoalEntity;
  horizon: string[];
  locale: GoalLocale;
  // Sum of the transfer series into the goal's source accounts by month (FR 7).
  transferByMonth: ReadonlyMap<string, number>;
  view: GoalUpcomingView;
}
// The figures of the current month the plan of the next months starts from.
export interface GoalUpcomingView {
  currentMonth: string;
  needed: number;
  saved: number;
  savedAtStart: number;
  skipped: boolean;
  state: GoalState;
}
export interface ReinvestmentUpcomingInput {
  horizon: string[];
  locale: FinancingLocale;
  // Planned incomes of the owner by month, cents (`GetPlannedIncomesByMonth`).
  plannedByMonth: ReadonlyMap<string, number>;
  settings: InvestmentReinvestmentSettingsEntity;
}
// A transfer series seen by its schedule (spec 098), for the goal plan (FR 7).
export interface TransferSeriesRule {
  amount: number;
  amountIn: null | number;
  endDate: null | string;
  firstNumber: number;
  frequency: RecurrenceFrequency;
  lastGeneratedNumber: number;
  skippedNumbers: number[];
  startDate: string;
  toAccountId: null | string;
}

// FR 3: the installments of the horizon not paid yet. A month paid ahead is `settled` (FR 7).
export function financingUpcoming(input: FinancingUpcomingInput): UpcomingItem[] {
  const { currentMonth, financing, horizon, locale, schedule } = input;

  if (
    financing.archivedAt !== null ||
    (schedule.paidOffMonth && schedule.paidOffMonth <= currentMonth)
  ) {
    return [];
  }

  const items: UpcomingItem[] = [];

  for (const row of schedule.months) {
    if (!horizon.includes(row.month) || row.settled || row.installment <= 0) {
      continue;
    }

    items.push({
      accountId: financing.accountId,
      amount: row.installment,
      assetId: null,
      categoryId: financing.categoryId,
      date: paymentDateOf(row.month, financing.paymentDay),
      description: installmentDescription(financing.name, row.number, row.total, locale),
      estimated: false,
      financing: { amortization: row.amortization, fees: row.fees, interest: row.interest },
      key: upcomingKey('FINANCING', financing.id, row.month),
      kind: FinanceInboxKind.EXPENSE,
      month: row.month,
      originId: financing.id,
      owner: financing.owner,
      ownerId: financing.ownerId,
      source: 'FINANCING',
      toAccountId: null,
    });
  }

  return items;
}
// FR 4: the months after the current one up to the deadline, from the plan of spec 168 (each month saving exactly its
// amount; a skipped current month is spread over the next ones), minus the transfer series already scheduled.
export function goalUpcoming(input: GoalUpcomingInput): UpcomingItem[] {
  const { destination, goal, horizon, locale, transferByMonth, view } = input;

  if (
    goal.archivedAt !== null ||
    !destination ||
    ['DONE', 'NO_SOURCE', 'OVERDUE'].includes(view.state)
  ) {
    return [];
  }

  const savedAfterCurrent = view.skipped
    ? view.saved
    : Math.max(view.saved, view.savedAtStart + view.needed);
  const plan = planRows({
    deadlineMonth: goal.deadlineMonth,
    fromMonth: addMonths(view.currentMonth, 1),
    saved: savedAfterCurrent,
    target: goal.target,
  });
  const items: UpcomingItem[] = [];

  for (const row of plan) {
    if (!horizon.includes(row.month)) {
      continue;
    }

    const amount = Math.max(0, row.amount - (transferByMonth.get(row.month) ?? 0));

    if (amount === 0) {
      continue;
    }

    items.push({
      accountId: goal.originAccountId,
      amount,
      assetId: destination.assetId,
      categoryId: null,
      date: itemDateOf(row.month, goal.itemDay),
      description: goalItemDescription(goal.name, locale),
      estimated: false,
      key: upcomingKey('GOAL', goal.id, row.month),
      kind: destination.kind,
      month: row.month,
      originId: goal.id,
      owner: goal.owner,
      ownerId: goal.ownerId,
      source: 'GOAL',
      toAccountId: destination.toAccountId,
    });
  }

  return items;
}
// FR 6: the planned incomes of each month rounded up to R$ 50 (no complement logic: nothing was recorded yet).
export function reinvestmentUpcoming(input: ReinvestmentUpcomingInput): UpcomingItem[] {
  const { horizon, locale, plannedByMonth, settings } = input;

  if (!settings.enabled) {
    return [];
  }

  const items: UpcomingItem[] = [];

  for (const month of horizon) {
    const amount = ceil50(plannedByMonth.get(month) ?? 0);

    if (amount <= 0) {
      continue;
    }

    items.push({
      accountId: settings.accountId,
      amount,
      assetId: null,
      categoryId: settings.categoryId,
      date: lastDayOfMonth(month),
      description: reinvestmentDescription(month, locale, false),
      estimated: true,
      key: upcomingKey('REINVESTMENT', settings.ownerId, month),
      kind: FinanceInboxKind.EXPENSE,
      month,
      originId: settings.ownerId,
      owner: settings.owner,
      ownerId: settings.ownerId,
      source: 'REINVESTMENT',
      toAccountId: null,
    });
  }

  return items;
}
// FR 7: what the active transfer series put into these accounts in each month of the horizon.
export function transferOccurrencesByMonth(
  series: TransferSeriesRule[],
  accountIds: ReadonlySet<string>,
  horizon: string[],
): Map<string, number> {
  const totals = new Map<string, number>();

  if (horizon.length === 0) {
    return totals;
  }

  const from = `${horizon[0]}-01`;
  const to = lastDayOfMonth(horizon[horizon.length - 1]);

  for (const rule of series) {
    if (!rule.toAccountId || !accountIds.has(rule.toAccountId)) {
      continue;
    }

    for (const occurrence of occurrencesBetween(rule, from, to)) {
      const number = rule.firstNumber - 1 + occurrence.k;
      const month = occurrence.date.slice(0, 7);

      if (number <= rule.lastGeneratedNumber || rule.skippedNumbers.includes(number)) {
        continue;
      }

      totals.set(month, (totals.get(month) ?? 0) + (rule.amountIn ?? rule.amount));
    }
  }

  return totals;
}
