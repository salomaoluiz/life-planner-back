import { faker } from '@faker-js/faker';

import FinanceInboxItemEntity from '@finance/domain/entity/FinanceInboxItemEntity';
import { FinanceInboxKind, FinanceInboxSource, FinanceInboxStatus } from '@finance/domain/enum';

import { toInboxItemOutput } from './inbox.service';
import { mocks, setup } from './inbox.service.mocks';

describe('findAll', () => {
  it('SHOULD resolve the owners, list the OPEN items AND map the API shape with the count', async () => {
    const result = await setup.findAll(mocks.userId, ['owner-1']);

    expect(mocks.financeAccessService.resolve).toHaveBeenCalledWith(mocks.userId);
    expect(mocks.getInboxItemsUseCase.execute).toHaveBeenCalledWith({
      accessibleOwners: mocks.accessibleOwners,
      ownerIds: ['owner-1'],
    });
    expect(result).toEqual({
      count: 1,
      items: [mocks.itemApi],
      upcomingOrigins: [mocks.upcomingOrigin],
    });
  });

  it('SHOULD read the upcoming origins for the same owners AND keep count to the real open items (spec 172 FR 8)', async () => {
    const result = await setup.findAll(mocks.userId, ['owner-1']);

    expect(mocks.getUpcomingInboxItemsUseCase.execute).toHaveBeenCalledTimes(1);
    expect(mocks.getUpcomingInboxItemsUseCase.execute).toHaveBeenCalledWith({
      accessibleOwners: mocks.accessibleOwners,
      ownerIds: ['owner-1'],
      today: expect.any(String),
    });
    expect(result.count).toBe(1);
    expect(result.items).toHaveLength(1);
  });

  it('SHOULD expose the null source fields AND the reinvestment month in the output', () => {
    const reinvestment = new FinanceInboxItemEntity({
      amount: 5000,
      createdAt: new Date('2026-12-31T12:00:00.000Z'),
      date: '2026-12-31',
      description: 'Reinvestment Dec 2026',
      id: 'inbox-2',
      kind: mocks.item.kind,
      month: '2026-12-01',
      owner: mocks.item.owner,
      ownerId: mocks.item.ownerId,
      source: mocks.item.source,
      updatedAt: new Date('2026-12-31T12:00:00.000Z'),
    });

    expect(toInboxItemOutput(reinvestment)).toMatchObject({
      accountId: null,
      categoryId: null,
      createdAt: '2026-12-31T12:00:00.000Z',
      creditCardId: null,
      month: '2026-12-01',
      sourceText: null,
      tokenName: null,
    });
  });
});

describe('count', () => {
  it('SHOULD return the count of the readable owners', async () => {
    expect(await setup.count(mocks.userId)).toEqual({ count: 1 });
    expect(mocks.getInboxCountUseCase.execute).toHaveBeenCalledWith({
      accessibleOwners: mocks.accessibleOwners,
      ownerIds: undefined,
    });
  });
});

describe('discard / restore', () => {
  it('SHOULD discard the item for the caller AND map the result', async () => {
    const result = await setup.discard(mocks.userId, mocks.item.id);

    expect(mocks.discardInboxItemUseCase.execute).toHaveBeenCalledWith({
      accessibleOwners: mocks.accessibleOwners,
      id: mocks.item.id,
      userId: mocks.userId,
    });
    expect(result).toEqual(mocks.itemApi);
  });

  it('SHOULD restore the item AND map the result', async () => {
    const result = await setup.restore(mocks.userId, mocks.item.id);

    expect(mocks.restoreInboxItemUseCase.execute).toHaveBeenCalledWith({
      accessibleOwners: mocks.accessibleOwners,
      id: mocks.item.id,
    });
    expect(result).toEqual(mocks.itemApi);
  });
});

describe('createExternal (spec 165 FR 24-29)', () => {
  const apiToken = {
    id: 'token-id',
    owner: 'USER' as const,
    ownerId: mocks.userId,
    scope: 'FINANCE_INBOX_CREATE' as const,
    userId: mocks.userId,
  };

  afterEach(() => jest.useRealTimers());

  it('SHOULD use today in the user time zone and pass the raw body fields to the use case', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-12-17T01:30:00.000Z'));
    mocks.getNotificationPreferencesUseCase.execute.mockResolvedValueOnce({
      disabledFamilyIds: [],
      preferences: { ...mocks.preferences, timeZone: 'America/Sao_Paulo' },
    });

    await setup.createExternal(apiToken, {
      amount: 'R$ 12,34',
      description: 'Padaria',
      source: 'Cartão Azul',
    });

    expect(mocks.getNotificationPreferencesUseCase.execute).toHaveBeenCalledWith({
      userId: mocks.userId,
    });
    expect(mocks.financeAccessService.resolve).toHaveBeenCalledWith(mocks.userId);
    expect(mocks.createExternalInboxItemUseCase.execute).toHaveBeenCalledWith(
      expect.objectContaining({
        accessibleOwners: mocks.accessibleOwners,
        amount: 'R$ 12,34',
        date: '2026-12-16',
        description: 'Padaria',
        kind: undefined,
        locale: 'pt-BR',
        owner: 'USER',
        ownerId: mocks.userId,
        source: 'Cartão Azul',
        today: '2026-12-16',
        tokenId: 'token-id',
        userId: mocks.userId,
      }),
    );
  });

  it('SHOULD convert an ISO date-time to the local date in another time zone AND pass a given day through', async () => {
    const now = new Date('2026-12-17T12:00:00.000Z');

    jest.useFakeTimers().setSystemTime(now);
    mocks.getNotificationPreferencesUseCase.execute.mockResolvedValueOnce({
      disabledFamilyIds: [],
      preferences: { ...mocks.preferences, locale: 'en-US', timeZone: 'Asia/Tokyo' },
    });

    await setup.createExternal(apiToken, {
      date: '2026-12-16T20:00:00.000Z',
      description: 'Bakery',
    });

    expect(mocks.createExternalInboxItemUseCase.execute).toHaveBeenLastCalledWith(
      expect.objectContaining({ date: '2026-12-17', locale: 'en-US', today: '2026-12-17' }),
    );

    await setup.createExternal(apiToken, { date: '2026-12-20', description: 'Bakery' });

    expect(mocks.createExternalInboxItemUseCase.execute).toHaveBeenLastCalledWith(
      expect.objectContaining({ date: '2026-12-20' }),
    );
  });

  it('SHOULD pass an invalid date through AND tolerate a non-object body', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-12-17T12:00:00.000Z'));

    await setup.createExternal(apiToken, { date: 'not-a-date', description: 'Bakery' });

    expect(mocks.createExternalInboxItemUseCase.execute).toHaveBeenLastCalledWith(
      expect.objectContaining({ date: 'not-a-date' }),
    );

    await setup.createExternal(apiToken, null);

    expect(mocks.createExternalInboxItemUseCase.execute).toHaveBeenLastCalledWith(
      expect.objectContaining({ amount: undefined, description: undefined }),
    );
  });
});

describe('financing items (spec 167)', () => {
  it('SHOULD materialize the missing items before listing AND attach the record panel', async () => {
    const financingId = faker.string.uuid();
    const panel = {
      amortization: 160000,
      color: null,
      fees: 0,
      icon: null,
      id: financingId,
      interest: 59600,
      mode: 'REDUCE_INSTALLMENT',
      month: '2027-01',
      name: 'Car',
    };
    mocks.getInboxItemsUseCase.execute.mockResolvedValueOnce([{ ...mocks.item, financingId }]);
    mocks.getFinancingItemPanelsUseCase.execute.mockResolvedValueOnce([panel]);

    const result = await setup.findAll(mocks.userId);

    expect(mocks.materializeFinancingItemsUseCase.execute).toHaveBeenCalledWith({
      owners: mocks.accessibleOwners,
      today: expect.any(String),
    });
    expect(result.items[0]).toMatchObject({ financing: panel, financingId });
  });

  it('SHOULD not read panels for items of other sources', async () => {
    await setup.findAll(mocks.userId);

    expect(mocks.getFinancingItemPanelsUseCase.execute).not.toHaveBeenCalled();
  });
});

describe('goal items (spec 168)', () => {
  const goalId = faker.string.uuid();
  const toAccountId = faker.string.uuid();
  const goalItem = {
    ...mocks.item,
    goalId,
    kind: FinanceInboxKind.TRANSFER,
    month: '2026-12-01',
    source: FinanceInboxSource.GOAL,
    toAccountId,
  };

  it('SHOULD list the goal fields AND attach the record panel of the goal', async () => {
    const panel = {
      cameIn: 34000,
      color: null,
      icon: 'printer',
      id: goalId,
      month: '2026-12',
      name: 'Printer',
      needed: 30000,
      sources: [{ id: toAccountId, kind: 'ACCOUNT', name: 'Savings' }],
    };

    mocks.getInboxItemsUseCase.execute.mockResolvedValueOnce([goalItem]);
    mocks.getGoalItemPanelsUseCase.execute.mockResolvedValueOnce([panel]);

    const result = await setup.findAll(mocks.userId);

    expect(mocks.getGoalItemPanelsUseCase.execute).toHaveBeenCalledWith({
      accessibleOwners: mocks.accessibleOwners,
      goalIds: [goalId],
      today: expect.any(String),
    });
    expect(result.items[0]).toMatchObject({
      goal: panel,
      goalId,
      kind: 'TRANSFER',
      source: 'GOAL',
      toAccountId,
    });
  });

  it('SHOULD not read goal panels WHEN no item belongs to a goal', async () => {
    await setup.findAll(mocks.userId);

    expect(mocks.getGoalItemPanelsUseCase.execute).not.toHaveBeenCalled();
  });

  it('SHOULD mark the month skipped on discard AND recalculate it on restore (AC 7)', async () => {
    mocks.discardInboxItemUseCase.execute.mockResolvedValueOnce({
      ...goalItem,
      status: FinanceInboxStatus.DISCARDED,
    });
    await setup.discard(mocks.userId, goalItem.id);

    expect(mocks.skipGoalMonthUseCase.execute).toHaveBeenLastCalledWith({
      goalId,
      month: '2026-12-01',
      skipped: true,
      today: expect.any(String),
    });

    mocks.restoreInboxItemUseCase.execute.mockResolvedValueOnce(goalItem);
    await setup.restore(mocks.userId, goalItem.id);

    expect(mocks.skipGoalMonthUseCase.execute).toHaveBeenLastCalledWith(
      expect.objectContaining({ goalId, skipped: false }),
    );
  });

  it('SHOULD not touch goals WHEN the item is not a goal item', async () => {
    await setup.discard(mocks.userId, mocks.item.id);
    await setup.restore(mocks.userId, mocks.item.id);

    expect(mocks.skipGoalMonthUseCase.execute).not.toHaveBeenCalled();
  });
});
