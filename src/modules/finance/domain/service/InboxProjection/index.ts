import FinanceInboxItemEntity from '@finance/domain/entity/FinanceInboxItemEntity';
import { FinanceInboxKind } from '@finance/domain/enum';
import { CurrencyCode, DEFAULT_CURRENCY } from '@finance/domain/enum/Currency';
import { firstUnpaidInvoiceMonth, invoiceMonthOf } from '@finance/domain/service/InvoiceCalculator';
import { matchesText } from '@finance/domain/service/TextMatch';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// Spec 166: an OPEN "To record" item seen as a projected, unpaid value.
export interface InboxProjectionItem {
  accountId: null | string;
  amount: number;
  categoryId: null | string;
  // Spec 166 FR 13: false when the item has no account or card (it counts in totals only).
  countsInBalance: boolean;
  creditCardId: null | string;
  // `YYYY-MM-DD` the item counts on: its own date, or today when it is past (FR 3).
  date: string;
  description: string;
  effectiveDate: string;
  id: string;
  // The stored item, for the payloads that list it (month `inbox`, invoice detail).
  item: FinanceInboxItemEntity;
  kind: FinanceInboxKind;
  owner: OwnerType;
  ownerId: string;
  // Income +, expense −.
  signed: number;
  source: string;
  sourceText: null | string;
}

// The list filters an item follows (spec 166 FR 16).
export interface InboxInvoiceEntry {
  // Positive cents of the expense items on the invoice month.
  amount: number;
  count: number;
  items: InboxProjectionItem[];
}
export interface InboxItemFilter {
  accountIds?: string[];
  categoryIds?: string[];
  creditCardIds?: string[];
  kind?: 'TRANSFER';
  paid?: boolean;
  q?: string;
}
export interface InboxShare {
  count: number;
  // Signed net of the counted items, cents.
  net: number;
  withoutDestination: { amount: number; count: number };
}

export function effectiveDateOf(date: string, today: string): string {
  return date > today ? date : today;
}
// Items that follow the filters. `paid=true` and `kind=TRANSFER` never match an item (it is neither paid nor a transfer).
export function filterInbox(
  items: InboxProjectionItem[],
  filter?: InboxItemFilter,
): InboxProjectionItem[] {
  if (!filter) {
    return items;
  }
  if (filter.paid === true || filter.kind === 'TRANSFER') {
    return [];
  }

  const accountIds = filter.accountIds?.length ? new Set(filter.accountIds) : undefined;
  const cardIds = filter.creditCardIds?.length ? new Set(filter.creditCardIds) : undefined;
  const categoryIds = filter.categoryIds?.length ? new Set(filter.categoryIds) : undefined;
  const q = filter.q?.trim();

  return items.filter((item) => {
    if (accountIds || cardIds) {
      const inAccount = accountIds && item.accountId && accountIds.has(item.accountId);
      const inCard = cardIds && item.creditCardId && cardIds.has(item.creditCardId);

      if (!inAccount && !inCard) {
        return false;
      }
    }
    if (categoryIds && (!item.categoryId || !categoryIds.has(item.categoryId))) {
      return false;
    }

    return !q || matchesText(item.description, q) || matchesText(item.sourceText ?? '', q);
  });
}
// Spec 166 FR 9: the expense items of one BRL card by the invoice month they land on: the month the closing rule gives
// the item date, or the first later month without a payment record. Income items never sit on a card.
export function inboxByInvoiceMonth(
  items: InboxProjectionItem[],
  card: { closingDay: number; currency?: CurrencyCode; id: string },
  paidMonths: ReadonlySet<string>,
): Map<string, InboxInvoiceEntry> {
  const result = new Map<string, InboxInvoiceEntry>();

  if ((card.currency ?? DEFAULT_CURRENCY) !== DEFAULT_CURRENCY) {
    return result;
  }

  for (const item of items) {
    if (item.creditCardId !== card.id || item.kind !== FinanceInboxKind.EXPENSE) {
      continue;
    }

    const month = firstUnpaidInvoiceMonth(invoiceMonthOf(item.date, card.closingDay), paidMonths);
    const current = result.get(month) ?? { amount: 0, count: 0, items: [] };

    result.set(month, {
      amount: current.amount + item.amount,
      count: current.count + 1,
      items: [...current.items, item],
    });
  }

  return result;
}
export function inboxShare(items: InboxProjectionItem[]): InboxShare {
  const without = items.filter((item) => !item.countsInBalance);

  return {
    count: items.length,
    net: items.reduce((total, item) => total + item.signed, 0),
    withoutDestination: {
      amount: without.reduce((total, item) => total + item.signed, 0),
      count: without.length,
    },
  };
}
export function signedAmountOf(item: Pick<FinanceInboxItemEntity, 'amount' | 'kind'>): number {
  return item.kind === FinanceInboxKind.INCOME ? item.amount : -item.amount;
}
export function toProjectionItems(
  items: FinanceInboxItemEntity[],
  today: string,
): InboxProjectionItem[] {
  return items.map((item) => ({
    accountId: item.accountId,
    amount: item.amount,
    categoryId: item.categoryId,
    countsInBalance: item.accountId !== null || item.creditCardId !== null,
    creditCardId: item.creditCardId,
    date: item.date,
    description: item.description,
    effectiveDate: effectiveDateOf(item.date, today),
    id: item.id,
    item,
    kind: item.kind,
    owner: item.owner,
    ownerId: item.ownerId,
    signed: signedAmountOf(item),
    source: item.source,
    sourceText: item.sourceText,
  }));
}
