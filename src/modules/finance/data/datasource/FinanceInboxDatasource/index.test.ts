import { mocks, setup, spies } from './index.mocks';

const ownerWhere = { OR: [{ owner: 'USER', owner_id: 'user-1' }] };

describe('reads', () => {
  it('SHOULD list the OPEN items of the owners by date then creation with the token name joined', async () => {
    spies.findMany.mockResolvedValue([mocks.row]);

    await expect(setup.findOpen(mocks.owners)).resolves.toEqual([mocks.row]);
    expect(spies.findMany).toHaveBeenCalledWith({
      include: mocks.include,
      orderBy: [{ date: 'asc' }, { created_at: 'asc' }, { id: 'asc' }],
      relationLoadStrategy: 'join',
      where: { ...ownerWhere, status: 'OPEN' },
    });
  });

  it('SHOULD count the OPEN items of the owners AND skip the query without owners', async () => {
    spies.count.mockResolvedValue(3);

    await expect(setup.countOpen(mocks.owners)).resolves.toBe(3);
    expect(spies.count).toHaveBeenCalledWith({ where: { ...ownerWhere, status: 'OPEN' } });
    expect(await setup.countOpen([])).toBe(0);
    expect(await setup.findOpen([])).toEqual([]);
    expect(spies.count).toHaveBeenCalledTimes(1);
    expect(spies.findMany).not.toHaveBeenCalled();
  });

  it('SHOULD read one item by id with the token name join', async () => {
    spies.findUnique.mockResolvedValue(mocks.row);

    await expect(setup.findById('inbox-1')).resolves.toEqual(mocks.row);
    expect(spies.findUnique).toHaveBeenCalledWith({
      include: mocks.include,
      relationLoadStrategy: 'join',
      where: { id: 'inbox-1' },
    });
  });

  it('SHOULD delete only the OPEN GOAL items of earlier months (spec 168 FR 20)', async () => {
    spies.deleteMany.mockResolvedValue({ count: 2 });

    await expect(setup.deleteOpenGoalBefore(mocks.date, ['goal-1'])).resolves.toBe(2);
    expect(spies.deleteMany).toHaveBeenCalledWith({
      where: {
        goal_id: { in: ['goal-1'] },
        month: { lt: mocks.date },
        source: 'GOAL',
        status: 'OPEN',
      },
    });
    await expect(setup.deleteOpenGoalBefore(mocks.date, [])).resolves.toBe(0);
    expect(spies.deleteMany).toHaveBeenCalledTimes(1);
  });

  it('SHOULD read the GOAL items of the goals in one month AND skip the read without goals (spec 168)', async () => {
    spies.findMany.mockResolvedValue([mocks.row]);

    await expect(setup.findGoalMonth(['goal-1'], mocks.date)).resolves.toEqual([mocks.row]);
    expect(spies.findMany).toHaveBeenCalledWith({
      include: mocks.include,
      relationLoadStrategy: 'join',
      where: { goal_id: { in: ['goal-1'] }, month: mocks.date, source: 'GOAL' },
    });
    await expect(setup.findGoalMonth([], mocks.date)).resolves.toEqual([]);
    expect(spies.findMany).toHaveBeenCalledTimes(1);
  });

  it('SHOULD read the REINVESTMENT items of one owner and month', async () => {
    spies.findMany.mockResolvedValue([mocks.row]);

    await setup.findReinvestmentMonth({
      month: mocks.date,
      owner: 'USER',
      owner_id: 'user-1',
    });

    expect(spies.findMany).toHaveBeenCalledWith({
      include: mocks.include,
      orderBy: [{ created_at: 'asc' }, { id: 'asc' }],
      relationLoadStrategy: 'join',
      where: {
        month: mocks.date,
        owner: 'USER',
        owner_id: 'user-1',
        source: 'REINVESTMENT',
      },
    });
  });

  it('SHOULD read the REINVESTMENT items of the owners in one month with ONE query (spec 172)', async () => {
    spies.findMany.mockResolvedValue([mocks.row]);

    await expect(
      setup.findReinvestmentMonthByOwners([{ owner: 'USER', owner_id: 'user-1' }], mocks.date),
    ).resolves.toEqual([mocks.row]);
    expect(spies.findMany).toHaveBeenCalledWith({
      include: mocks.include,
      orderBy: [{ created_at: 'asc' }, { id: 'asc' }],
      relationLoadStrategy: 'join',
      where: {
        month: mocks.date,
        OR: [{ owner: 'USER', owner_id: 'user-1' }],
        source: 'REINVESTMENT',
      },
    });
    await expect(setup.findReinvestmentMonthByOwners([], mocks.date)).resolves.toEqual([]);
    expect(spies.findMany).toHaveBeenCalledTimes(1);
  });

  it('SHOULD lock the settings row AND read the month items with ONE statement (spec 165 FR 15)', async () => {
    const rows = [
      {
        amount: 15000,
        discarded_amount: null,
        id: 'inbox-1',
        settings_account_id: null,
        settings_category_id: 'cat-1',
        settings_enabled: true,
        settings_updated_at: new Date('2026-12-01T00:00:00.000Z'),
        status: 'OPEN',
      },
    ];

    spies.queryRaw.mockResolvedValue(rows);

    await expect(
      setup.findReinvestmentForSync({
        month: mocks.date,
        owner: 'USER',
        owner_id: 'user-1',
      }),
    ).resolves.toEqual(rows);
    expect(spies.queryRaw).toHaveBeenCalledTimes(1);
  });

  it('SHOULD find the most recent API item of a token with the same dedup key', async () => {
    const since = new Date('2026-12-16T15:00:00.000Z');

    spies.findFirst.mockResolvedValue(mocks.row);

    await expect(
      setup.findRecentApiItem({ dedup_key: 'dedup-1', since, token_id: 'token-1' }),
    ).resolves.toEqual(mocks.row);
    expect(spies.findFirst).toHaveBeenCalledWith({
      include: mocks.include,
      orderBy: { created_at: 'desc' },
      relationLoadStrategy: 'join',
      where: {
        created_at: { gte: since },
        dedup_key: 'dedup-1',
        token_id: 'token-1',
      },
    });
  });
});

describe('writes', () => {
  it('SHOULD create an item with its columns AND return it with the token join', async () => {
    const params = {
      amount: 1234,
      currency: 'BRL',
      date: mocks.date,
      description: 'Bakery',
      kind: 'EXPENSE' as const,
      owner: 'USER' as const,
      owner_id: 'user-1',
      source: 'API' as const,
    };

    spies.create.mockResolvedValue(mocks.row);

    await setup.create(params);

    expect(spies.create).toHaveBeenCalledWith({
      data: params,
      include: mocks.include,
      relationLoadStrategy: 'join',
    });
  });

  it('SHOULD update only the sent columns AND return the joined item', async () => {
    const params = {
      discarded_amount: 1234,
      discarded_at: new Date('2026-12-20T10:00:00.000Z'),
      discarded_by: 'user-1',
      status: 'DISCARDED' as const,
    };

    spies.update.mockResolvedValue({ ...mocks.row, status: 'DISCARDED' });

    await setup.update('inbox-1', params);

    expect(spies.update).toHaveBeenCalledWith({
      data: params,
      include: mocks.include,
      relationLoadStrategy: 'join',
      where: { id: 'inbox-1' },
    });
  });

  it('SHOULD delete one item by id', async () => {
    await setup.deleteById('inbox-1');

    expect(spies.deleteMany).toHaveBeenCalledWith({ where: { id: 'inbox-1' } });
  });

  it('SHOULD delete the RECORDED/DISCARDED items changed before the cutoff with ONE statement', async () => {
    const before = new Date('2026-11-16T12:00:00.000Z');

    spies.deleteMany.mockResolvedValue({ count: 4 });

    await expect(setup.deleteClosed(before)).resolves.toBe(4);
    expect(spies.deleteMany).toHaveBeenCalledWith({
      where: {
        OR: [
          { discarded_at: { lt: before }, status: 'DISCARDED' },
          { recorded_at: { lt: before }, status: 'RECORDED' },
        ],
      },
    });
  });
});
