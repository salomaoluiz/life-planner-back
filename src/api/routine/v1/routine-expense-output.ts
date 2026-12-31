import {
  CandidateApiType,
  CategoryLookupApiType,
  ExpenseItemApiType,
  ExpensesApiType,
} from '@api/routine/v1/dto/routine-expense.dto';
import CategoryEntity from '@finance/domain/entity/CategoryEntity';
import { RoutineExpenseItem, RoutineLinkCandidate } from '@finance/domain/entity/RoutineLink';
import {
  convert,
  RoutineLast12Totals,
  RoutineMonthTotals,
  RoutineStockTotals,
  shiftMonth,
} from '@finance/domain/service/RoutineExpenseTotals';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export const BRL = 'BRL';
const MAX_PATH_LEVELS = 8;

// `currency|date` -> the rate of the day (the latest one on or before it), as the API read them in ONE call.
export type PayerNames = Map<string, string>;
export type RateTable = Map<string, number>;

export function lastDayOf(month: string): string {
  const [year, number] = month.split('-').map(Number);

  return `${month}-${String(new Date(Date.UTC(year, number, 0)).getUTCDate()).padStart(2, '0')}`;
}
export function rateKey(currency: string, date: string): string {
  return `${currency}|${date}`;
}
// Spec 187 decision 6: a stock month is converted at the rate on or before min(last day of the month, today).
export function stockRateDate(month: string, today: string): string {
  const last = lastDayOf(month);

  return last < today ? last : today;
}
export function toCandidate(
  candidate: RoutineLinkCandidate,
  names: PayerNames,
  familyRoutine: boolean,
): CandidateApiType {
  return {
    ...(candidate.categoryId ? { categoryId: candidate.categoryId } : {}),
    currency: candidate.currency,
    ...(candidate.currentRoutine ? { currentRoutine: candidate.currentRoutine } : {}),
    date: candidate.date,
    description: candidate.description,
    ...(candidate.frequency ? { frequency: candidate.frequency } : {}),
    groupId: candidate.groupId,
    groupType: candidate.groupType,
    ...(candidate.installmentCount ? { installmentCount: candidate.installmentCount } : {}),
    kind: candidate.kind,
    ...(familyRoutine && candidate.owner === OwnerType.USER
      ? payerOf(candidate.ownerId, names)
      : {}),
    ...(candidate.projected ? { projected: true as const } : {}),
    ...(candidate.sourceName ? { sourceName: candidate.sourceName } : {}),
    value: candidate.value,
  };
}
export function toExpenseItem(
  item: RoutineExpenseItem,
  names: PayerNames,
  rates: RateTable,
  familyRoutine: boolean,
): ExpenseItemApiType {
  return {
    ...brlOf(item, rates),
    canOpen: item.canOpen,
    canRemove: item.canRemove,
    ...(item.categoryId ? { categoryId: item.categoryId } : {}),
    currency: item.currency,
    date: item.date,
    description: item.description,
    groupId: item.groupId,
    groupType: item.groupType,
    id: item.id,
    ...(item.installment ? { installment: item.installment } : {}),
    kind: item.kind,
    ...(item.occurrence ? { occurrence: item.occurrence } : {}),
    ...(item.paid ? { paid: true as const } : {}),
    ...(familyRoutine ? payerOf(item.payerId, names) : {}),
    ...(familyRoutine && item.personal ? { personal: true as const } : {}),
    ...(item.planned ? { planned: true as const } : {}),
    ...(item.sourceName ? { sourceName: item.sourceName } : {}),
    ...(item.taskId ? { taskId: item.taskId } : {}),
    value: item.value,
  };
}
export function windowStart(month: string, currentMonth: string): string {
  const start = shiftMonth(currentMonth, -11);

  return month < start ? month : start;
}

function brlOf(item: RoutineExpenseItem, rates: RateTable): { approx?: true; valueBrl?: number } {
  if (item.currency === BRL) {
    return { valueBrl: item.value };
  }

  const rate = rates.get(rateKey(item.currency, item.date));

  // A foreign row without a stored rate has no BRL value and is left out of the totals.
  return rate === undefined ? {} : { approx: true, valueBrl: convert(item.value, rate) };
}
function payerOf(
  payerId: string | undefined,
  names: PayerNames,
): { payer: { id: string; name: string } } | Record<string, never> {
  // The name only: never the e-mail (the lookup keeps id and name).
  return payerId ? { payer: { id: payerId, name: names.get(payerId) ?? '' } } : {};
}

// The names root to leaf (`["Pet health", "Vet"]`); a parent the requester cannot read stops the path.
export function toCategoryLookups(
  ids: (null | string | undefined)[],
  categories: CategoryEntity[],
): CategoryLookupApiType[] {
  const byId = new Map(categories.map((category) => [category.id, category]));
  const wanted = [...new Set(ids.filter((id): id is string => Boolean(id)))];

  return wanted.flatMap((id) => {
    const category = byId.get(id);

    return category
      ? [
          {
            color: category.iconColor,
            icon: category.icon,
            id,
            name: category.name,
            path: pathOf(category, byId),
          },
        ]
      : [];
  });
}
export function toSummary(
  totals: { last12: RoutineLast12Totals; month: RoutineMonthTotals },
  stock: RoutineStockTotals,
): NonNullable<ExpensesApiType['summary']> {
  const { last12, month } = totals;

  return {
    last12: {
      ...(last12.approx ? { approx: true as const } : {}),
      average: last12.average,
      byMonth: last12.byMonth,
      byTask: last12.byTask,
      ...(last12.missingRate > 0 ? { missingRate: last12.missingRate } : {}),
      total: last12.total,
    },
    month: {
      ...(month.approx ? { approx: true as const } : {}),
      count: month.count,
      missingRate: month.missingRate,
      month: month.month,
      ...(month.planned === undefined ? {} : { planned: month.planned }),
      ...(month.plannedCount === undefined ? {} : { plannedCount: month.plannedCount }),
      total: month.total,
    },
    stock: {
      approx: stock.approx,
      last12: stock.last12,
      ...(stock.missingRate > 0 ? { missingRate: stock.missingRate } : {}),
      month: stock.month,
      noValueCount: stock.noValueCount,
    },
  };
}

function pathOf(category: CategoryEntity, byId: Map<string, CategoryEntity>): string[] {
  const names = [category.name];
  let parentId = category.parentId;

  for (let level = 0; level < MAX_PATH_LEVELS && parentId; level += 1) {
    const parent = byId.get(parentId);

    if (!parent) {
      break;
    }

    names.unshift(parent.name);
    parentId = parent.parentId;
  }

  return names;
}
