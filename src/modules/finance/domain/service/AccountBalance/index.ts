import AccountEntity from '@finance/domain/entity/AccountEntity';

export interface AccountWithBalances {
  account: AccountEntity;
  // initial + Σ signed(paid rows): the stored ledger
  balance: number;
  // Spec 166: net cents and count of the open "To record" items of the account counted in `projectedBalance`.
  inboxAmount: number;
  inboxCount: number;
  // balance + Σ signed(unpaid rows dated up to the last day of today's month) + the open inbox items
  projectedBalance: number;
}
// Spec 166: the open inbox items of one account due up to the end of today's month (signed cents).
export interface InboxAccountSums {
  amount: number;
  count: number;
}
// Signed sum (income +, expense −) of the unpaid rows dated up to the end of today's month.
export interface UnpaidSums {
  accountId: string;
  dueByEndOfMonth: number;
}

// `today` is `YYYY-MM-DD`; the result is the last calendar day of that month.
export function endOfMonth(today: string): string {
  const [year, month] = today.split('-').map(Number);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();

  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
}

// The ledger already counts only paid rows: the projection adds the unpaid ones due this month (overdue included).
export function withBalances(
  account: AccountEntity,
  unpaid?: UnpaidSums,
  inbox?: InboxAccountSums,
): AccountWithBalances {
  return {
    account,
    balance: account.ledgerBalance,
    inboxAmount: inbox?.amount ?? 0,
    inboxCount: inbox?.count ?? 0,
    projectedBalance: account.ledgerBalance + (unpaid?.dueByEndOfMonth ?? 0) + (inbox?.amount ?? 0),
  };
}
