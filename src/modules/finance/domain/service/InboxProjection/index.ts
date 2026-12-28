import FinanceInboxItemEntity from '@finance/domain/entity/FinanceInboxItemEntity';
import { FinanceInboxKind } from '@finance/domain/enum';
import { CurrencyCode, DEFAULT_CURRENCY } from '@finance/domain/enum/Currency';
import { firstUnpaidInvoiceMonth, invoiceMonthOf } from '@finance/domain/service/InvoiceCalculator';
import { matchesText } from '@finance/domain/service/TextMatch';
import { UpcomingItem } from '@finance/domain/service/UpcomingInbox';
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
  // The stored item, for the payloads that list it (month `inbox`, invoice detail). Spec 172: an upcoming item has none.
  item?: FinanceInboxItemEntity;
  kind: FinanceInboxKind;
  // Spec 172: `{SOURCE}:{originId}:{YYYY-MM}`, only on an upcoming item (its `id` is the same key).
  key?: string;
  // Spec 168 FR 21: a TRANSFER and a CONTRIBUTION item move money between the owner's own accounts and investments:
  // they never change the income and expense totals (only the balances).
  outsideTotals: boolean;
  owner: OwnerType;
  ownerId: string;
  // Income +, expense −. A TRANSFER or CONTRIBUTION item is the amount leaving its origin account.
  signed: number;
  source: string;
  sourceText: null | string;
  // Spec 168: the account a TRANSFER item goes into (+amount on its day).
  toAccountId: null | string;
  // Spec 172: the computed item of a month after the current one (no stored row, never in an invoice).
  upcoming?: UpcomingItem;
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
// Items that follow the filters. `paid=true` never matches an item (it is not paid); `kind=TRANSFER` keeps the GOAL
// transfer items only (spec 168), and the account filter also matches the account a transfer item goes into.
export function filterInbox(
  items: InboxProjectionItem[],
  filter?: InboxItemFilter,
): InboxProjectionItem[] {
  if (!filter) {
    return items;
  }
  if (filter.paid === true) {
    return [];
  }

  const accountIds = filter.accountIds?.length ? new Set(filter.accountIds) : undefined;
  const cardIds = filter.creditCardIds?.length ? new Set(filter.creditCardIds) : undefined;
  const categoryIds = filter.categoryIds?.length ? new Set(filter.categoryIds) : undefined;
  const q = filter.q?.trim();

  return items.filter((item) => {
    if (filter.kind === 'TRANSFER' && item.kind !== FinanceInboxKind.TRANSFER) {
      return false;
    }
    if (accountIds || cardIds) {
      const inAccount =
        accountIds !== undefined &&
        (isIn(accountIds, item.accountId) || isIn(accountIds, item.toAccountId));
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

function isIn(ids: Set<string>, id: null | string | undefined): boolean {
  return id !== null && id !== undefined && ids.has(id);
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
export function isOutsideTotals(kind: FinanceInboxKind): boolean {
  return kind === FinanceInboxKind.TRANSFER || kind === FinanceInboxKind.CONTRIBUTION;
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
    countsInBalance:
      item.accountId !== null || item.creditCardId !== null || item.toAccountId !== null,
    creditCardId: item.creditCardId,
    date: item.date,
    description: item.description,
    effectiveDate: effectiveDateOf(item.date, today),
    id: item.id,
    item,
    kind: item.kind,
    outsideTotals: isOutsideTotals(item.kind),
    owner: item.owner,
    ownerId: item.ownerId,
    signed: signedAmountOf(item),
    source: item.source,
    sourceText: item.sourceText,
    toAccountId: item.toAccountId,
  }));
}
// Spec 172 FR 16: an upcoming item as a projected value (`signed = -amount`, goal items outside the totals).
export function isUpcomingProjection(
  item: InboxProjectionItem,
): item is { key: string; upcoming: UpcomingItem } & InboxProjectionItem {
  return item.upcoming !== undefined;
}
export function toUpcomingProjectionItem(
  upcoming: UpcomingItem,
  today: string,
): InboxProjectionItem {
  return {
    accountId: upcoming.accountId,
    amount: upcoming.amount,
    categoryId: upcoming.categoryId,
    countsInBalance: upcoming.accountId !== null || upcoming.toAccountId !== null,
    creditCardId: null,
    date: upcoming.date,
    description: upcoming.description,
    effectiveDate: effectiveDateOf(upcoming.date, today),
    id: upcoming.key,
    key: upcoming.key,
    kind: upcoming.kind,
    outsideTotals: isOutsideTotals(upcoming.kind),
    owner: upcoming.owner,
    ownerId: upcoming.ownerId,
    signed: -upcoming.amount,
    source: upcoming.source,
    sourceText: null,
    toAccountId: upcoming.toAccountId,
    upcoming,
  };
}
