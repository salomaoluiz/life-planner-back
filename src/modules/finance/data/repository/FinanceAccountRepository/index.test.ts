import { AccountStatus, AccountType } from '@finance/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { mocks, setup, spies } from './index.mocks';

describe('createAccount', () => {
  it('SHOULD translate to snake_case columns AND map the result', async () => {
    const result = await setup.createAccount({
      currency: 'BRL' as const,
      icon: 'bank',
      initialBalance: 10,
      name: 'Checking',
      owner: OwnerType.USER,
      ownerId: 'owner-id',
      status: AccountStatus.ACTIVE,
      type: AccountType.BROKERAGE,
    });

    expect(mocks.accountDatasource.create).toHaveBeenCalledWith({
      currency: 'BRL' as const,
      icon: 'bank',
      initial_balance: 10,
      ledger_balance: 10,
      name: 'Checking',
      owner: 'USER',
      owner_id: 'owner-id',
      status: 'ACTIVE',
      type: 'BROKERAGE',
    });
    expect(spies.mapper.toDomain).toHaveBeenCalledWith(mocks.accountPersistence);
    expect(result).toBe(mocks.accountEntity);
  });
});

describe('deleteAccount', () => {
  it('SHOULD delegate to the datasource', async () => {
    await setup.deleteAccount('id-1');

    expect(mocks.accountDatasource.delete).toHaveBeenCalledWith('id-1');
  });
});

describe('existsByOwner', () => {
  it('SHOULD ask the datasource with snake_case columns', async () => {
    const result = await setup.existsByOwner({ owner: OwnerType.FAMILY, ownerId: 'fam' });

    expect(mocks.accountDatasource.exists).toHaveBeenCalledWith({
      owner: 'FAMILY',
      owner_id: 'fam',
    });
    expect(result).toBe(true);
  });
});

describe('findAccountById', () => {
  it('SHOULD map the row WHEN found', async () => {
    expect(await setup.findAccountById('id-1')).toBe(mocks.accountEntity);
  });

  it('SHOULD return undefined WHEN not found', async () => {
    mocks.accountDatasource.findById.mockResolvedValueOnce(null);

    expect(await setup.findAccountById('id-1')).toBeUndefined();
    expect(spies.mapper.toDomain).not.toHaveBeenCalled();
  });
});

describe('findAccounts', () => {
  it('SHOULD map every row', async () => {
    const owners = [{ owner: OwnerType.USER, ownerId: 'u' }];

    const result = await setup.findAccounts(owners);

    expect(mocks.accountDatasource.findByOwners).toHaveBeenCalledWith(owners);
    expect(result).toEqual([mocks.accountEntity]);
  });
});

describe('findUnpaidSums', () => {
  it("SHOULD pass the end of today's month to the datasource AND map the rows to camelCase", async () => {
    mocks.accountDatasource.findUnpaidSums.mockResolvedValue([
      { account_id: 'acc-1', due_by_end_of_month: -400 },
    ]);

    const result = await setup.findUnpaidSums({ accountIds: ['acc-1'], today: '2026-02-10' });

    expect(mocks.accountDatasource.findUnpaidSums).toHaveBeenCalledWith({
      account_ids: ['acc-1'],
      end_of_month: '2026-02-28',
    });
    expect(result).toEqual([{ accountId: 'acc-1', dueByEndOfMonth: -400 }]);
  });
});

describe('updateAccount', () => {
  it('SHOULD forward only the editable fields AND map the result', async () => {
    const result = await setup.updateAccount({ id: 'id-1', name: 'New' });

    expect(mocks.accountDatasource.update).toHaveBeenCalledWith({
      icon: undefined,
      id: 'id-1',
      name: 'New',
      status: undefined,
      type: undefined,
    });
    expect(result).toBe(mocks.accountEntity);
  });
});

describe('updateAccount clearFavorites (spec 094)', () => {
  it('SHOULD forward clearFavorites as clear_favorites', async () => {
    await setup.updateAccount({ clearFavorites: true, id: 'id-1', status: 'ARCHIVED' as never });

    expect(mocks.accountDatasource.update).toHaveBeenCalledWith(
      expect.objectContaining({ clear_favorites: true }),
    );
  });
});

describe('findAccountsByIds', () => {
  it('SHOULD map the rows to entities', async () => {
    expect(await setup.findAccountsByIds(['id-1'])).toEqual([mocks.accountEntity]);
    expect(mocks.accountDatasource.findByIds).toHaveBeenCalledWith(['id-1']);
  });
});

describe('findPaidSumsFrom / findUnpaidSumsUntil', () => {
  it('SHOULD translate params AND rows', async () => {
    const row = { account_id: 'a', amount: -5, date: '2026-11-02' };
    mocks.accountDatasource.findPaidSumsFrom.mockResolvedValueOnce([row]);
    mocks.accountDatasource.findUnpaidSumsUntil.mockResolvedValueOnce([row]);

    const expected = [{ accountId: 'a', amount: -5, date: '2026-11-02' }];

    expect(await setup.findPaidSumsFrom({ accountIds: ['a'], from: '2026-11-01' })).toEqual(
      expected,
    );
    expect(mocks.accountDatasource.findPaidSumsFrom).toHaveBeenCalledWith({
      account_ids: ['a'],
      from: '2026-11-01',
    });
    expect(await setup.findUnpaidSumsUntil({ accountIds: ['a'], to: '2026-11-30' })).toEqual(
      expected,
    );
    expect(mocks.accountDatasource.findUnpaidSumsUntil).toHaveBeenCalledWith({
      account_ids: ['a'],
      to: '2026-11-30',
    });
  });
});

describe('findPaidInflows', () => {
  it('SHOULD translate the params AND map the rows to camelCase', async () => {
    mocks.accountDatasource.findPaidInflows.mockResolvedValue([
      { account_id: 'acc-1', amount: 900 },
    ]);

    const result = await setup.findPaidInflows({
      accountIds: ['acc-1'],
      from: '2026-12-01',
      to: '2026-12-11',
    });

    expect(mocks.accountDatasource.findPaidInflows).toHaveBeenCalledWith({
      account_ids: ['acc-1'],
      from: '2026-12-01',
      to: '2026-12-11',
    });
    expect(result).toEqual([{ accountId: 'acc-1', amount: 900 }]);
  });
});

describe('findPaidTransferInflows (spec 168)', () => {
  it('SHOULD translate the params AND map the rows to camelCase', async () => {
    mocks.accountDatasource.findPaidTransferInflows.mockResolvedValue([
      { account_id: 'acc-1', amount: 900, from_account_id: 'acc-2' },
    ]);

    const result = await setup.findPaidTransferInflows({
      accountIds: ['acc-1'],
      from: '2026-12-01',
      to: '2026-12-11',
    });

    expect(mocks.accountDatasource.findPaidTransferInflows).toHaveBeenCalledWith({
      account_ids: ['acc-1'],
      from: '2026-12-01',
      to: '2026-12-11',
    });
    expect(result).toEqual([{ accountId: 'acc-1', amount: 900, fromAccountId: 'acc-2' }]);
  });
});
