import { FinanceInboxKind, FinanceInboxSource, FinanceInboxStatus } from '@finance/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { mocks, setup, spies } from './index.mocks';

const personal = { owner: OwnerType.USER, ownerId: 'user-1' };
const family = { owner: OwnerType.FAMILY, ownerId: 'family-1' };

describe('reads', () => {
  it('SHOULD read the OPEN items and the count of snake_case owners AND map the rows', async () => {
    await expect(setup.findOpenInboxItems([personal, family])).resolves.toEqual([
      mocks.inboxEntity,
    ]);
    expect(mocks.inboxDatasource.findOpen).toHaveBeenCalledWith([
      { owner: 'USER', owner_id: 'user-1' },
      { owner: 'FAMILY', owner_id: 'family-1' },
    ]);
    expect(spies.mapper.toDomain).toHaveBeenCalledWith(mocks.inboxPersistence);

    await expect(setup.countOpenInboxItems([personal])).resolves.toBe(2);
    expect(mocks.inboxDatasource.countOpen).toHaveBeenCalledWith([
      { owner: 'USER', owner_id: 'user-1' },
    ]);
  });

  it('SHOULD read the REINVESTMENT items of the owners for a month AND map the rows (spec 172)', async () => {
    await expect(setup.findReinvestmentItems([personal, family], '2026-12-01')).resolves.toEqual([
      mocks.inboxEntity,
    ]);
    expect(mocks.inboxDatasource.findReinvestmentMonthByOwners).toHaveBeenCalledWith(
      [
        { owner: 'USER', owner_id: 'user-1' },
        { owner: 'FAMILY', owner_id: 'family-1' },
      ],
      new Date('2026-12-01T00:00:00.000Z'),
    );
  });

  it('SHOULD read the GOAL items of a month with the first-day date AND map the rows (spec 168)', async () => {
    await expect(setup.findGoalItems(['goal-1'], '2026-12-01')).resolves.toEqual([
      mocks.inboxEntity,
    ]);
    expect(mocks.inboxDatasource.findGoalMonth).toHaveBeenCalledWith(
      ['goal-1'],
      new Date('2026-12-01T00:00:00.000Z'),
    );
  });

  it('SHOULD delete the OPEN GOAL items before a month with a first-day date (spec 168 FR 20)', async () => {
    await expect(setup.deleteOpenGoalItemsBefore('2027-01-01', ['goal-1'])).resolves.toBe(2);
    expect(mocks.inboxDatasource.deleteOpenGoalBefore).toHaveBeenCalledWith(
      new Date('2027-01-01T00:00:00.000Z'),
      ['goal-1'],
    );
  });

  it('SHOULD map the item by id, or return undefined WHEN not found', async () => {
    await expect(setup.findInboxItemById('inbox-1')).resolves.toBe(mocks.inboxEntity);

    mocks.inboxDatasource.findById.mockResolvedValueOnce(null);

    await expect(setup.findInboxItemById('inbox-2')).resolves.toBeUndefined();
  });

  it('SHOULD read the REINVESTMENT month items with a calendar month converted to a UTC date', async () => {
    await expect(
      setup.findReinvestmentMonthItems({
        month: '2026-12-01',
        owner: OwnerType.USER,
        ownerId: 'user-1',
      }),
    ).resolves.toEqual([mocks.inboxEntity]);
    expect(mocks.inboxDatasource.findReinvestmentMonth).toHaveBeenCalledWith({
      month: new Date('2026-12-01T00:00:00.000Z'),
      owner: 'USER',
      owner_id: 'user-1',
    });
  });

  it('SHOULD map the sync state with its settings AND month items, or no settings WHEN the owner has no row', async () => {
    mocks.inboxDatasource.findReinvestmentForSync.mockResolvedValueOnce([
      {
        amount: 15000,
        discarded_amount: null,
        id: 'inbox-1',
        settings_account_id: 'account-1',
        settings_category_id: 'category-1',
        settings_enabled: true,
        settings_updated_at: new Date('2026-12-01T00:00:00.000Z'),
        status: 'OPEN',
      },
      {
        amount: 5000,
        discarded_amount: 5000,
        id: 'inbox-2',
        settings_account_id: 'account-1',
        settings_category_id: 'category-1',
        settings_enabled: true,
        settings_updated_at: new Date('2026-12-01T00:00:00.000Z'),
        status: 'DISCARDED',
      },
    ]);

    const state = await setup.findReinvestmentForSync({
      month: '2026-12-01',
      owner: OwnerType.USER,
      ownerId: 'user-1',
    });

    expect(mocks.inboxDatasource.findReinvestmentForSync).toHaveBeenCalledWith({
      month: new Date('2026-12-01T00:00:00.000Z'),
      owner: 'USER',
      owner_id: 'user-1',
    });
    expect(state.settings).toMatchObject({
      accountId: 'account-1',
      categoryId: 'category-1',
      enabled: true,
      owner: OwnerType.USER,
      ownerId: 'user-1',
    });
    expect(state.items).toEqual([
      { amount: 15000, discardedAmount: null, id: 'inbox-1', status: FinanceInboxStatus.OPEN },
      { amount: 5000, discardedAmount: 5000, id: 'inbox-2', status: FinanceInboxStatus.DISCARDED },
    ]);

    mocks.inboxDatasource.findReinvestmentForSync.mockResolvedValueOnce([
      {
        amount: null,
        discarded_amount: null,
        id: null,
        settings_account_id: null,
        settings_category_id: null,
        settings_enabled: false,
        settings_updated_at: new Date('2026-12-01T00:00:00.000Z'),
        status: null,
      },
    ]);

    const disabled = await setup.findReinvestmentForSync({
      month: '2026-12-01',
      owner: OwnerType.USER,
      ownerId: 'user-1',
    });

    expect(disabled.items).toEqual([]);
    expect(disabled.settings?.enabled).toBe(false);

    mocks.inboxDatasource.findReinvestmentForSync.mockResolvedValueOnce([]);
    await expect(
      setup.findReinvestmentForSync({
        month: '2026-12-01',
        owner: OwnerType.USER,
        ownerId: 'user-1',
      }),
    ).resolves.toEqual({ items: [], settings: undefined });
  });

  it('SHOULD read the recent API item of a token, or undefined WHEN none', async () => {
    const since = new Date('2026-12-16T15:00:00.000Z');

    await expect(
      setup.findRecentApiItem({ dedupKey: 'dedup-1', since, tokenId: 'token-1' }),
    ).resolves.toBe(mocks.inboxEntity);
    expect(mocks.inboxDatasource.findRecentApiItem).toHaveBeenCalledWith({
      dedup_key: 'dedup-1',
      since,
      token_id: 'token-1',
    });

    mocks.inboxDatasource.findRecentApiItem.mockResolvedValueOnce(null);

    await expect(
      setup.findRecentApiItem({ dedupKey: 'dedup-2', since, tokenId: 'token-1' }),
    ).resolves.toBeUndefined();
  });
});

describe('writes', () => {
  it('SHOULD translate the create params to columns with UTC dates AND map the result', async () => {
    await expect(
      setup.createInboxItem({
        accountId: 'account-1',
        amount: 5000,
        categoryId: 'category-1',
        creditCardId: null,
        currency: 'BRL',
        date: '2026-12-31',
        dedupKey: 'dedup-1',
        description: 'Reinvestment Dec 2026',
        kind: FinanceInboxKind.EXPENSE,
        missingFxCount: 1,
        month: '2026-12-01',
        owner: OwnerType.USER,
        ownerId: 'user-1',
        source: FinanceInboxSource.REINVESTMENT,
        sourceText: null,
        tokenId: null,
      }),
    ).resolves.toBe(mocks.inboxEntity);

    expect(mocks.inboxDatasource.create).toHaveBeenCalledWith({
      account_id: 'account-1',
      amount: 5000,
      category_id: 'category-1',
      credit_card_id: null,
      currency: 'BRL',
      date: new Date('2026-12-31T00:00:00.000Z'),
      dedup_key: 'dedup-1',
      description: 'Reinvestment Dec 2026',
      kind: 'EXPENSE',
      missing_fx_count: 1,
      month: new Date('2026-12-01T00:00:00.000Z'),
      owner: 'USER',
      owner_id: 'user-1',
      source: 'REINVESTMENT',
      source_text: null,
      token_id: null,
    });
    expect(spies.mapper.toDomain).toHaveBeenCalledWith(mocks.inboxPersistence);
  });

  it('SHOULD keep a null month as null on create', async () => {
    await setup.createInboxItem({
      amount: 1234,
      currency: 'BRL',
      date: '2026-12-16',
      description: 'Bakery',
      kind: FinanceInboxKind.EXPENSE,
      month: null,
      owner: OwnerType.USER,
      ownerId: 'user-1',
      source: FinanceInboxSource.API,
    });

    expect(mocks.inboxDatasource.create).toHaveBeenCalledWith(
      expect.objectContaining({ month: null }),
    );
  });

  it('SHOULD update the item with the given columns AND map the result', async () => {
    const at = new Date('2026-12-20T10:00:00.000Z');

    await expect(
      setup.updateInboxItem('inbox-1', {
        discardedAmount: 1234,
        discardedAt: at,
        discardedBy: 'user-1',
        status: FinanceInboxStatus.DISCARDED,
      }),
    ).resolves.toBe(mocks.inboxEntity);
    expect(mocks.inboxDatasource.update).toHaveBeenCalledWith('inbox-1', {
      account_id: undefined,
      amount: undefined,
      category_id: undefined,
      credit_card_id: undefined,
      description: undefined,
      discarded_amount: 1234,
      discarded_at: at,
      discarded_by: 'user-1',
      missing_fx_count: undefined,
      recorded_at: undefined,
      recorded_by: undefined,
      source_text: undefined,
      status: 'DISCARDED',
      transaction_id: undefined,
    });
  });

  it('SHOULD delegate the cleanup cutoff and the delete by id', async () => {
    const before = new Date('2026-11-16T12:00:00.000Z');

    await expect(setup.deleteClosedInboxItems(before)).resolves.toBe(3);
    expect(mocks.inboxDatasource.deleteClosed).toHaveBeenCalledWith(before);

    await setup.deleteInboxItem('inbox-1');
    expect(mocks.inboxDatasource.deleteById).toHaveBeenCalledWith('inbox-1');
  });
});
