import { TripExpenseItem, TripGroupType, TripRow } from '@finance/domain/entity/TripLink';
import { SystemCategoryKey, TransactionType } from '@finance/domain/enum';

export const TRIP_EXPENSES_PAGE_SIZE = 30;

function groupOf(row: TripRow): { groupId: string; groupType: TripGroupType } {
  if (row.transferId) {
    return { groupId: row.transferId, groupType: TripGroupType.TRANSFER };
  }
  if (row.splitId) {
    return { groupId: row.splitId, groupType: TripGroupType.SPLIT };
  }
  if (row.installmentPlanId) {
    return { groupId: row.installmentPlanId, groupType: TripGroupType.INSTALLMENT_PLAN };
  }
  if (row.recurrenceId) {
    return { groupId: row.recurrenceId, groupType: TripGroupType.RECURRENCE };
  }

  return { groupId: row.id, groupType: TripGroupType.SINGLE };
}
function sourceOf(row: TripRow): string | undefined {
  return row.accountName ?? row.cardTitle ?? undefined;
}

// Spec 144 rules 16, 18, 19: one item per row, except a split (one item for its parts) and a transfer (one item for the
// out side; the in and fee sides stay out of the list and only count in the totals).
export function buildTripExpenseItems(rows: TripRow[]): TripExpenseItem[] {
  const items: TripExpenseItem[] = [];
  const splits = new Map<string, TripExpenseItem>();

  for (const row of rows) {
    const { groupId, groupType } = groupOf(row);
    const base = {
      ...(row.bookingId ? { bookingId: row.bookingId } : {}),
      categoryId: row.categoryId,
      currency: row.currency,
      date: row.date,
      description: row.description,
      groupId,
      groupType,
      id: row.id,
      owner: row.owner,
      ownerId: row.ownerId,
      ...(sourceOf(row) ? { sourceName: sourceOf(row) } : {}),
      ...(row.projected ? { projected: true as const } : {}),
      ...(row.amountEstimated ? { estimated: true as const } : {}),
      ...(row.local
        ? {
            original: {
              amount: row.local.originalAmount,
              currency: row.local.originalCurrency,
              fxRate: row.local.fxRate,
            },
          }
        : {}),
    };

    if (groupType === TripGroupType.TRANSFER) {
      if (row.systemKey === SystemCategoryKey.TRANSFER_OUT) {
        items.push({
          ...base,
          description: row.transferDescription ?? row.description,
          kind: 'TRANSFER',
          outsideTotal: true,
          value: row.value,
        });
      }
      continue;
    }

    if (groupType === TripGroupType.SPLIT) {
      const signed = (row.type === TransactionType.EXPENSE ? 1 : -1) * row.value;
      const known = splits.get(groupId);

      if (known) {
        known.value += signed;
        continue;
      }

      const item: TripExpenseItem = {
        ...base,
        description: row.splitDescription ?? row.description,
        id: groupId,
        kind: 'EXPENSE',
        value: signed,
      };
      splits.set(groupId, item);
      items.push(item);
      continue;
    }

    items.push({
      ...base,
      ...(row.installmentNumber && row.installmentCount
        ? { installment: { count: row.installmentCount, number: row.installmentNumber } }
        : {}),
      ...(groupType === TripGroupType.RECURRENCE && row.occurrenceNumber
        ? { occurrence: { number: row.occurrenceNumber } }
        : {}),
      kind: row.type,
      value: row.value,
    });
  }

  for (const item of splits.values()) {
    item.kind = item.value < 0 ? 'INCOME' : 'EXPENSE';
    item.value = Math.abs(item.value);
  }

  return items.sort((a, b) =>
    a.date === b.date ? b.id.localeCompare(a.id) : b.date.localeCompare(a.date),
  );
}

// The page after `cursor` (`date|id` of the last item served), 30 items, plus the next cursor.
export function cursorOf(item: Pick<TripExpenseItem, 'date' | 'id'>): string {
  return `${item.date}|${item.id}`;
}
export function pageTripExpenseItems(
  items: TripExpenseItem[],
  cursor?: string,
  size = TRIP_EXPENSES_PAGE_SIZE,
): { items: TripExpenseItem[]; nextCursor: null | string } {
  const start = cursor ? items.findIndex((item) => cursorOf(item) === cursor) + 1 : 0;
  const page = items.slice(start, start + size);
  const last = page[page.length - 1];

  return {
    items: page,
    nextCursor: last && start + size < items.length ? cursorOf(last) : null,
  };
}
