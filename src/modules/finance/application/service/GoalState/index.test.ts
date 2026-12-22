import { FinanceInboxKind, FinanceInboxStatus } from '@finance/domain/enum';

import {
  buildGoal,
  buildGoalMonth,
  buildGoalSource,
  figuresOf,
  itemOf,
  repositories,
  setup,
  TODAY,
} from './index.mocks';

describe('load', () => {
  it('SHOULD read the numbers of a goal without a stored row (AC 1)', async () => {
    repositories.goals.findGoalMonths.mockResolvedValue([]);

    const [view] = await setup.load([buildGoal()], TODAY);

    expect(view).toMatchObject({
      cameIn: 0,
      left: 30000,
      month: '2026-12',
      needed: 30000,
      saved: 90000,
      savedAtStart: 90000,
      state: 'ON_TRACK',
    });
    expect(view.monthRow).toBeUndefined();
  });

  it('SHOULD keep the stored amount of the month while money comes in (AC 3)', async () => {
    repositories.goals.findGoalMonths.mockResolvedValue([
      buildGoalMonth({ needed: 138500, savedAtStart: 1200000 }),
    ]);
    repositories.figures.load.mockResolvedValue(
      figuresOf({ balance: 1250000, balanceStart: 1200000, inflow: 50000 }),
    );

    const [view] = await setup.load([buildGoal({ target: 3000000 })], TODAY);

    expect(view).toMatchObject({ cameIn: 50000, left: 88500, needed: 138500 });
  });

  it('SHOULD be AHEAD with nothing left WHEN more than needed came in (AC 2)', async () => {
    repositories.figures.load.mockResolvedValue(figuresOf({ balance: 124000, inflow: 34000 }));

    const [view] = await setup.load([buildGoal()], TODAY);

    expect(view).toMatchObject({ cameIn: 34000, left: 0, needed: 30000, state: 'AHEAD' });
  });

  it('SHOULD ignore a salary but count a transfer from outside for a SINCE_START checking source (AC 4)', async () => {
    const goal = buildGoal({
      sources: [
        buildGoalSource({
          accountId: 'account-checking',
          baseline: 400000,
          mode: 'SINCE_START',
        }),
      ],
      target: 5000000,
    });

    repositories.figures.load.mockResolvedValue(
      figuresOf(
        { balance: 1000000, balanceStart: 400000, inflow: 600000, type: 'CHECKING' },
        'account-checking',
      ),
    );

    const [salary] = await setup.load([goal], TODAY);

    expect(salary.cameIn).toBe(0);

    repositories.figures.load.mockResolvedValue(
      figuresOf(
        {
          balance: 1000000,
          balanceStart: 400000,
          inflow: 620000,
          transferIns: [
            { accountId: 'account-checking', amount: 20000, fromAccountId: 'account-other' },
            { accountId: 'account-checking', amount: 5000, fromAccountId: 'account-checking' },
          ],
          type: 'CHECKING',
        },
        'account-checking',
      ),
    );

    const [withTransfer] = await setup.load([goal], TODAY);

    // The transfer from the goal's own source account is not new money.
    expect(withTransfer.cameIn).toBe(20000);
    // The saved total still follows balance - baseline.
    expect(withTransfer.saved).toBe(600000);
  });

  it('SHOULD count a source up to its cap (AC 5)', async () => {
    repositories.figures.load.mockResolvedValue(figuresOf({ balance: 1200000 }));

    const [view] = await setup.load(
      [buildGoal({ sources: [buildGoalSource({ cap: 1000000 })], target: 5000000 })],
      TODAY,
    );

    expect(view.saved).toBe(1000000);
    expect(view.sources[0]).toMatchObject({ cap: 1000000, counted: 1000000, value: 1200000 });
  });

  it('SHOULD only count what is still free under the cap as came in', async () => {
    repositories.figures.load.mockResolvedValue(
      figuresOf({ balance: 1200000, balanceStart: 980000, inflow: 220000 }),
    );

    const [view] = await setup.load(
      [buildGoal({ sources: [buildGoalSource({ cap: 1000000 })], target: 5000000 })],
      TODAY,
    );

    expect(view.cameIn).toBe(20000);
  });

  it('SHOULD show BEHIND only from the second month of the goal', async () => {
    const rows = [
      buildGoalMonth({ cameIn: 10000, month: '2026-11', needed: 30000 }),
      buildGoalMonth({ month: '2026-12' }),
    ];

    repositories.goals.findGoalMonths.mockResolvedValue(rows);

    const [created] = await setup.load([buildGoal()], TODAY);
    const [older] = await setup.load(
      [buildGoal({ createdAt: new Date('2026-10-20T10:00:00.000Z') })],
      TODAY,
    );

    expect(created.state).toBe('ON_TRACK');
    expect(older.state).toBe('BEHIND');
  });

  it('SHOULD be DONE with no item WHEN saved reaches the target AND OVERDUE after the deadline', async () => {
    repositories.figures.load.mockResolvedValue(figuresOf({ balance: 300000 }));

    const [done] = await setup.load([buildGoal()], TODAY);

    expect(done).toMatchObject({ doneMonth: '2026-12', state: 'DONE' });

    repositories.figures.load.mockResolvedValue(figuresOf({ balance: 100000 }));

    const [overdue] = await setup.load([buildGoal({ deadlineMonth: '2026-10' })], TODAY);

    expect(overdue.state).toBe('OVERDUE');
  });

  it('SHOULD be NO_SOURCE WHEN every source was deleted', async () => {
    const [view] = await setup.load([buildGoal({ sources: [] })], TODAY);

    expect(view.state).toBe('NO_SOURCE');
  });

  it('SHOULD recompute the amount from the saved value at the end of the previous month WHEN asked (FR 3)', async () => {
    repositories.figures.load.mockResolvedValue(figuresOf({ balance: 90000, balanceStart: 60000 }));

    const [stored] = await setup.load([buildGoal()], TODAY);
    const [recalculated] = await setup.load([buildGoal()], TODAY, new Set(['goal-1']));

    expect(stored.needed).toBe(30000);
    expect(recalculated).toMatchObject({ needed: 34300, savedAtStart: 60000 });
  });

  it('SHOULD return nothing for no goals without reading anything', async () => {
    await expect(setup.load([], TODAY)).resolves.toEqual([]);
    expect(repositories.figures.load).not.toHaveBeenCalled();
  });
});

describe('syncState', () => {
  async function viewOf(
    item?: ReturnType<typeof itemOf>,
    figures = figuresOf(),
    goal = buildGoal(),
  ) {
    repositories.figures.load.mockResolvedValue(figures);
    repositories.inbox.findGoalItems.mockResolvedValue(item ? [item] : []);

    return (await setup.load([goal], TODAY))[0];
  }

  it('SHOULD create the item of the month with the destination of the first source (AC 1)', async () => {
    const item = await setup.syncState(await viewOf());

    expect(repositories.inbox.createInboxItem).toHaveBeenCalledWith({
      accountId: 'account-origin',
      amount: 30000,
      assetId: null,
      currency: 'BRL',
      date: '2026-12-01',
      description: 'Guardar para Printer',
      goalId: 'goal-1',
      kind: FinanceInboxKind.TRANSFER,
      month: '2026-12-01',
      owner: 'USER',
      ownerId: 'user-1',
      source: 'GOAL',
      toAccountId: 'account-savings',
    });
    expect(item?.id).toBe('item-new');
  });

  it('SHOULD create a CONTRIBUTION item WHEN the first source is an asset, in English WHEN asked', async () => {
    const goal = buildGoal({
      itemDay: 31,
      sources: [buildGoalSource({ accountId: null, assetId: 'asset-1', kind: 'ASSET' })],
    });
    const view = await viewOf(undefined, figuresOf(), goal);

    await setup.syncState(view, 'en-US');

    expect(repositories.inbox.createInboxItem).toHaveBeenCalledWith(
      expect.objectContaining({
        assetId: 'asset-1',
        date: '2026-12-31',
        description: 'Save for Printer',
        kind: FinanceInboxKind.CONTRIBUTION,
        toAccountId: null,
      }),
    );
  });

  it('SHOULD write nothing WHEN the open item already has the right amount (idempotent)', async () => {
    const view = await viewOf(itemOf());

    await setup.syncState(view);
    await setup.syncState(view);

    expect(repositories.inbox.createInboxItem).not.toHaveBeenCalled();
    expect(repositories.inbox.updateInboxItem).not.toHaveBeenCalled();
  });

  it('SHOULD lower the open item as money comes in (AC 3)', async () => {
    repositories.goals.findGoalMonths.mockResolvedValue([buildGoalMonth({ needed: 138500 })]);

    const view = await viewOf(
      itemOf({ amount: 138500 }),
      figuresOf({ balance: 1250000, inflow: 100000 }),
      buildGoal({ target: 3000000 }),
    );
    const updated = await setup.syncState(view);

    expect(repositories.inbox.updateInboxItem).toHaveBeenCalledWith(
      'item-1',
      expect.objectContaining({ amount: 38500 }),
    );
    expect(updated?.amount).toBe(38500);
  });

  it('SHOULD complete the open item WHEN the month is full (AC 2)', async () => {
    const view = await viewOf(itemOf(), figuresOf({ balance: 124000, inflow: 34000 }));

    await setup.syncState(view);

    expect(repositories.inbox.updateInboxItem).toHaveBeenCalledWith('item-1', {
      recordedAt: expect.any(Date),
      status: FinanceInboxStatus.RECORDED,
    });
  });

  it('SHOULD reopen a completed item WHEN the inflows go down (AC 3)', async () => {
    const view = await viewOf(itemOf({ status: FinanceInboxStatus.RECORDED }));

    await setup.syncState(view);

    expect(repositories.inbox.updateInboxItem).toHaveBeenCalledWith(
      'item-1',
      expect.objectContaining({
        amount: 30000,
        recordedAt: null,
        recordedBy: null,
        status: FinanceInboxStatus.OPEN,
      }),
    );
  });

  it('SHOULD leave a skipped item alone', async () => {
    const view = await viewOf(itemOf({ status: FinanceInboxStatus.DISCARDED }));

    await setup.syncState(view);

    expect(view.skipped).toBe(true);
    expect(repositories.inbox.updateInboxItem).not.toHaveBeenCalled();
    expect(repositories.inbox.deleteInboxItem).not.toHaveBeenCalled();
  });

  it('SHOULD delete the open item of a DONE goal, an archived goal and a goal without source (AC 10)', async () => {
    const done = await viewOf(itemOf(), figuresOf({ balance: 300000 }));

    await setup.syncState(done);
    expect(repositories.inbox.deleteInboxItem).toHaveBeenCalledWith('item-1');

    const archived = await viewOf(itemOf(), figuresOf(), buildGoal({ archivedAt: new Date() }));

    await setup.syncState(archived);
    expect(repositories.inbox.deleteInboxItem).toHaveBeenCalledTimes(2);

    const noSource = await viewOf(itemOf(), figuresOf(), buildGoal({ sources: [] }));

    await setup.syncState(noSource);
    expect(repositories.inbox.deleteInboxItem).toHaveBeenCalledTimes(3);
  });

  it('SHOULD keep the language of an existing item WHEN no locale is given AND follow a renamed goal', async () => {
    const view = await viewOf(itemOf({ description: 'Save for Old name' }));

    await setup.syncState(view);

    expect(repositories.inbox.updateInboxItem).toHaveBeenCalledWith(
      'item-1',
      expect.objectContaining({ description: 'Save for Printer' }),
    );
  });

  it('SHOULD clamp the amount of an item to the integer of the inbox', async () => {
    const view = await viewOf();

    await setup.syncState({ ...view, left: 9999999999 });

    expect(repositories.inbox.createInboxItem).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 2147483647 }),
    );
  });
});

describe('ensureRows and sync', () => {
  it('SHOULD create the month row of an active goal that has none', async () => {
    repositories.goals.findGoalMonths.mockResolvedValue([]);

    const [view] = await setup.load([buildGoal()], TODAY);

    await setup.ensureRows([view, { ...view, goal: buildGoal({ archivedAt: new Date() }) }]);

    expect(repositories.goals.upsertGoalMonth).toHaveBeenCalledTimes(1);
    expect(repositories.goals.upsertGoalMonth).toHaveBeenCalledWith({
      goalId: 'goal-1',
      month: '2026-12',
      needed: 30000,
      savedAtStart: 90000,
    });
  });

  it('SHOULD load, create the row and sync the item, returning the item as it is afterwards', async () => {
    repositories.goals.findGoalMonths.mockResolvedValue([]);

    const view = await setup.sync(buildGoal(), TODAY, 'pt-BR');

    expect(repositories.goals.upsertGoalMonth).toHaveBeenCalled();
    expect(view.item?.id).toBe('item-new');
    expect(view.skipped).toBe(false);
  });
});
