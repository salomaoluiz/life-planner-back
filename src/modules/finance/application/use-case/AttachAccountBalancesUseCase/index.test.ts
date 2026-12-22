import { ValidationError } from '@shared/domain/error/ValidationError';

import { mocks, setup } from './index.mocks';

it('SHOULD read the unpaid sums of ALL the accounts in ONE call AND derive each balance from its ledger', async () => {
  mocks.accountRepository.findUnpaidSums.mockResolvedValue([
    { accountId: 'account-a', dueByEndOfMonth: -400 },
  ]);

  const result = await setup.execute({
    accounts: [mocks.accountA, mocks.accountB],
    today: mocks.today,
  });

  expect(mocks.accountRepository.findUnpaidSums).toHaveBeenCalledTimes(1);
  expect(mocks.accountRepository.findUnpaidSums).toHaveBeenCalledWith({
    accountIds: ['account-a', 'account-b'],
    today: mocks.today,
  });
  expect(result).toEqual([
    {
      account: mocks.accountA,
      balance: 15000,
      inboxAmount: 0,
      inboxCount: 0,
      projectedBalance: 14600,
    },
    {
      account: mocks.accountB,
      balance: -300,
      inboxAmount: 0,
      inboxCount: 0,
      projectedBalance: -300,
    },
  ]);
});

it('SHOULD return [] WITHOUT querying WHEN there are no accounts', async () => {
  expect(await setup.execute({ accounts: [], today: mocks.today })).toEqual([]);
  expect(mocks.accountRepository.findUnpaidSums).not.toHaveBeenCalled();
});

it.each([
  ['a missing today', { today: undefined }],
  ['an impossible date', { today: '2026-02-30' }],
  ['a timestamp', { today: '2026-10-15T10:00:00Z' }],
])('SHOULD throw ValidationError WHEN the input has %s', async (_label, patch) => {
  await expect(setup.execute({ accounts: [mocks.accountA], ...patch } as never)).rejects.toThrow(
    ValidationError,
  );
  expect(mocks.accountRepository.findUnpaidSums).not.toHaveBeenCalled();
});

describe('spec 166: open inbox items', () => {
  function item(patch: Record<string, unknown>) {
    return {
      accountId: 'account-a',
      effectiveDate: '2026-10-20',
      signed: -10000,
      ...patch,
    } as never;
  }

  it('SHOULD add the items due up to the end of the month AND keep the balance (AC 1)', async () => {
    mocks.accountRepository.findUnpaidSums.mockResolvedValue([]);

    const [a, b] = await setup.execute({
      accounts: [mocks.accountA, mocks.accountB],
      inbox: [
        item({}),
        item({ effectiveDate: '2026-10-31', signed: 2500 }),
        item({ effectiveDate: '2026-11-01' }),
        item({ accountId: null }),
        item({ accountId: 'account-b', signed: -300 }),
      ],
      today: '2026-10-15',
    });

    expect(a).toMatchObject({
      balance: 15000,
      inboxAmount: -7500,
      inboxCount: 2,
      projectedBalance: 7500,
    });
    expect(b).toMatchObject({ inboxAmount: -300, inboxCount: 1, projectedBalance: -600 });
  });

  it('SHOULD lower the origin AND raise the account a TRANSFER item goes into (spec 168 FR 21)', async () => {
    mocks.accountRepository.findUnpaidSums.mockResolvedValue([]);

    const [a, b] = await setup.execute({
      accounts: [mocks.accountA, mocks.accountB],
      inbox: [
        item({ amount: 30000, signed: -30000, toAccountId: 'account-b' }),
        // No origin: only the destination counts.
        item({ accountId: null, amount: 5000, signed: -5000, toAccountId: 'account-b' }),
      ],
      today: '2026-10-15',
    });

    expect(a).toMatchObject({ inboxAmount: -30000, inboxCount: 1 });
    expect(b).toMatchObject({ inboxAmount: 35000, inboxCount: 2 });
  });
});
