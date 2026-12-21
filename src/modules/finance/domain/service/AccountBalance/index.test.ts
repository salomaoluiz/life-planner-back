import { endOfMonth, withBalances } from './index';
import { mocks } from './index.mocks';

describe('endOfMonth', () => {
  it.each([
    ['2026-10-15', '2026-10-31'],
    ['2026-10-31', '2026-10-31'],
    ['2026-04-30', '2026-04-30'],
    ['2026-02-10', '2026-02-28'],
    ['2028-02-10', '2028-02-29'],
    ['2026-12-31', '2026-12-31'],
    ['2026-01-01', '2026-01-31'],
  ])('SHOULD turn %s into the last day of its month %s', (today, expected) => {
    expect(endOfMonth(today)).toBe(expected);
  });
});

describe('withBalances', () => {
  it('SHOULD equal the ledger WHEN there is no unpaid row due this month', () => {
    expect(withBalances(mocks.account)).toEqual({
      account: mocks.account,
      balance: 15000,
      inboxAmount: 0,
      inboxCount: 0,
      projectedBalance: 15000,
    });
  });

  it('SHOULD keep the ledger as the current balance AND add the unpaid rows to the projection', () => {
    const result = withBalances(mocks.account, {
      accountId: mocks.account.id,
      dueByEndOfMonth: -400,
    });

    expect(result.balance).toBe(15000);
    expect(result.projectedBalance).toBe(14600);
  });
});

describe('withBalances with inbox (spec 166)', () => {
  it('SHOULD keep the balance AND add the open items to the projection (AC 1)', () => {
    const result = withBalances(mocks.account, undefined, { amount: -10000, count: 1 });

    expect(result).toMatchObject({
      balance: 15000,
      inboxAmount: -10000,
      inboxCount: 1,
      projectedBalance: 5000,
    });
  });
});
