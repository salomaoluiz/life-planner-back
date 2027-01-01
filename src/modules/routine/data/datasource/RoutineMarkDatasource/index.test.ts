import { RoutineMarkWrite } from '@routine/domain/repository';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { order, setup, spies } from './index.mocks';

const owners = [
  { owner: OwnerType.USER, ownerId: 'u1' },
  { owner: OwnerType.FAMILY, ownerId: 'f1' },
];
const write = {
  doneById: null,
  doneOn: '2026-12-21',
  dueDate: '2026-12-21',
  id: 'm1',
  markedAt: new Date('2026-12-21T12:00:00.000Z'),
  markedById: 'u1',
  skipReason: 'later',
  skipReasonKey: 'NO_TIME',
  status: 'SKIPPED',
  taskId: 't1',
  turnUserId: null,
  weight: 4,
} as RoutineMarkWrite;

describe('RoutineMarkDatasource', () => {
  it('SHOULD read the day tasks with ONE joined query over the owners', async () => {
    const datasource = await setup();

    spies.taskFindMany.mockResolvedValue([]);
    await datasource.findDayTasks(owners);

    expect(spies.taskFindMany).toHaveBeenCalledTimes(1);
    expect(spies.taskFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        relationLoadStrategy: 'join',
        where: {
          archived_at: null,
          routine: {
            archived_at: null,
            OR: [
              { owner: 'USER', owner_id: 'u1' },
              { owner: 'FAMILY', owner_id: 'f1' },
            ],
          },
        },
      }),
    );
    await expect(datasource.findDayTasks([])).resolves.toEqual([]);
    expect(spies.taskFindMany).toHaveBeenCalledTimes(1);
  });

  it('SHOULD read the timed tasks with ONE joined query (EXACT, INTERVAL and ONCE, date bounds, owner OR)', async () => {
    const datasource = await setup();

    spies.taskFindMany.mockResolvedValue([]);
    await datasource.findTimedTasks({ from: '2026-12-23', owners, to: '2026-12-25' });

    expect(spies.taskFindMany).toHaveBeenCalledTimes(1);
    expect(spies.taskFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        relationLoadStrategy: 'join',
        where: {
          archived_at: null,
          frequency_kind: { in: ['INTERVAL', 'ONCE'] },
          OR: [{ end_date: null }, { end_date: { gte: new Date('2026-12-23T00:00:00.000Z') } }],
          routine: {
            archived_at: null,
            OR: [
              { owner: 'USER', owner_id: 'u1' },
              { owner: 'FAMILY', owner_id: 'f1' },
            ],
          },
          start_date: { lte: new Date('2026-12-25T00:00:00.000Z') },
          time_kind: 'EXACT',
        },
      }),
    );
  });

  it('SHOULD read every owner without the owners filter, one routine by id and nothing for an empty owner list', async () => {
    const datasource = await setup();

    spies.taskFindMany.mockResolvedValue([]);
    await datasource.findTimedTasks({ from: '2026-12-23', to: '2026-12-25' });
    await datasource.findTimedTasks({ from: '2026-12-23', routineId: 'r1', to: '2026-12-25' });
    await expect(
      datasource.findTimedTasks({ from: '2026-12-23', owners: [], to: '2026-12-25' }),
    ).resolves.toEqual([]);

    expect(spies.taskFindMany).toHaveBeenCalledTimes(2);
    expect(spies.taskFindMany.mock.calls[0][0].where.routine).toEqual({ archived_at: null });
    expect(spies.taskFindMany.mock.calls[1][0].where.routine).toEqual({
      archived_at: null,
      id: 'r1',
    });
  });

  it('SHOULD read the week tasks without the archived filters AND return [] for no owners (spec 178)', async () => {
    const datasource = await setup();

    spies.taskFindMany.mockClear();
    spies.taskFindMany.mockResolvedValue([]);
    await datasource.findWeekTasks(owners);

    expect(spies.taskFindMany).toHaveBeenCalledTimes(1);
    expect(spies.taskFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        relationLoadStrategy: 'join',
        where: {
          routine: {
            OR: [
              { owner: 'USER', owner_id: 'u1' },
              { owner: 'FAMILY', owner_id: 'f1' },
            ],
          },
        },
      }),
    );
    await expect(datasource.findWeekTasks([])).resolves.toEqual([]);
    expect(spies.taskFindMany).toHaveBeenCalledTimes(1);
  });

  describe('findMarks (ONE raw statement)', () => {
    function markRow(id: string, closed: null | number = null) {
      return { closed_since_rotation: closed, id, task_id: 't1' };
    }

    it('SHOULD read the window OR the ONCE tasks plus the latest mark of the floating tasks in ONE statement', async () => {
      const datasource = await setup();

      spies.queryRaw.mockResolvedValue([]);
      await datasource.findMarks({
        floatingTaskIds: ['t3'],
        from: '2026-12-14',
        onceTaskIds: ['t2'],
        taskIds: ['t1', 't2', 't3'],
        to: '2026-12-28',
      });

      expect(spies.queryRaw).toHaveBeenCalledTimes(1);

      const statement = spies.queryRaw.mock.calls[0][0];

      expect(statement.sql).toContain('DISTINCT ON');
      expect(statement.sql).toContain('ANY(');
      expect(statement.sql).toContain('UNION ALL');
      expect(statement.sql).toContain('closed_since_rotation');
      expect(statement.sql).toContain('routine_task_rotations');
      expect(statement.values).toEqual(
        expect.arrayContaining([['t1', 't2', 't3'], '2026-12-14', '2026-12-28', ['t2'], ['t3']]),
      );
    });

    it('SHOULD leave the latest-mark branch out without floating tasks', async () => {
      const datasource = await setup();

      spies.queryRaw.mockResolvedValue([]);
      await datasource.findMarks({
        from: '2026-12-14',
        onceTaskIds: [],
        taskIds: ['t1'],
        to: '2026-12-28',
      });

      expect(spies.queryRaw.mock.calls[0][0].sql).not.toContain('DISTINCT ON');
    });

    it('SHOULD return a mark that is both in the window and the latest once, with its closed count', async () => {
      const datasource = await setup();

      spies.queryRaw.mockResolvedValue([markRow('m1'), markRow('m2'), markRow('m1', 3)]);

      await expect(
        datasource.findMarks({
          floatingTaskIds: ['t1'],
          from: '2026-12-14',
          onceTaskIds: [],
          taskIds: ['t1'],
          to: '2026-12-28',
        }),
      ).resolves.toEqual([markRow('m1', 3), markRow('m2')]);
    });

    it('SHOULD NOT query without tasks', async () => {
      const datasource = await setup();

      await expect(
        datasource.findMarks({
          from: '2026-12-14',
          onceTaskIds: [],
          taskIds: [],
          to: '2026-12-28',
        }),
      ).resolves.toEqual([]);
      expect(spies.queryRaw).not.toHaveBeenCalled();
    });
  });

  describe('findMaintenanceMarks (ONE raw statement)', () => {
    it('SHOULD union the window, the latest and the latest DONE mark in ONE call', async () => {
      const datasource = await setup();

      spies.queryRaw.mockResolvedValue([{ kind: 'LATEST' }]);

      await expect(
        datasource.findMaintenanceMarks({ from: '2026-10-18', taskIds: ['t1'], to: '2026-12-24' }),
      ).resolves.toEqual([{ kind: 'LATEST' }]);
      expect(spies.queryRaw).toHaveBeenCalledTimes(1);

      const statement = spies.queryRaw.mock.calls[0][0];

      expect(statement.sql.match(/DISTINCT ON/g)).toHaveLength(2);
      expect(statement.sql.match(/UNION ALL/g)).toHaveLength(2);
      expect(statement.sql).toContain(`'WINDOW'`);
      expect(statement.sql).toContain(`'LAST_DONE'`);
      expect(statement.sql).toContain(`'DONE'::"RoutineMarkStatus"`);
    });

    it('SHOULD NOT query without tasks', async () => {
      const datasource = await setup();

      await expect(
        datasource.findMaintenanceMarks({ from: '2026-10-18', taskIds: [], to: '2026-12-24' }),
      ).resolves.toEqual([]);
      expect(spies.queryRaw).not.toHaveBeenCalled();
    });
  });

  describe('the other mark reads add the latest-mark branch for floating tasks', () => {
    it('SHOULD keep the findMany path without floating tasks', async () => {
      const datasource = await setup();

      spies.markFindMany.mockResolvedValue([]);
      await datasource.findTaskMarks({
        from: '2026-12-01',
        once: false,
        taskId: 't1',
        to: '2026-12-31',
      });
      await datasource.findMarkSummaries({ from: '2026-12-01', routineId: 'r1' });
      await datasource.findReportMarks({ from: '2026-12-01', taskIds: ['t1'], to: '2026-12-31' });

      expect(spies.markFindMany).toHaveBeenCalledTimes(3);
      expect(spies.queryRaw).not.toHaveBeenCalled();
    });

    it('SHOULD read the history marks with the latest one of a floating task', async () => {
      const datasource = await setup();

      spies.queryRaw.mockResolvedValue([]);
      await datasource.findTaskMarks({
        floating: true,
        from: '2026-12-01',
        once: false,
        taskId: 't1',
        to: '2026-12-31',
      });

      expect(spies.queryRaw).toHaveBeenCalledTimes(1);
      expect(spies.queryRaw.mock.calls[0][0].sql).toContain('max(x."due_date")');
      expect(spies.markFindMany).not.toHaveBeenCalled();
    });

    it('SHOULD read the summaries and the report marks with the latest mark of the floating tasks', async () => {
      const datasource = await setup();

      spies.queryRaw.mockResolvedValue([]);
      await datasource.findMarkSummaries({
        floatingTaskIds: ['t1'],
        from: '2026-12-01',
        routineId: 'r1',
      });
      await datasource.findReportMarks({
        floatingTaskIds: ['t1'],
        from: '2026-12-01',
        taskIds: ['t1', 't2'],
        to: '2026-12-31',
      });

      expect(spies.queryRaw).toHaveBeenCalledTimes(2);
      expect(spies.queryRaw.mock.calls[0][0].sql).toContain('max(x."due_date")');
      expect(spies.queryRaw.mock.calls[1][0].sql).toContain('max(x."due_date")');
      expect(spies.markFindMany).not.toHaveBeenCalled();
    });
  });

  it('SHOULD read the latest mark with its closed count AND the previous mark inside the lock', async () => {
    const datasource = await setup();

    spies.queryRaw.mockResolvedValueOnce([]).mockResolvedValueOnce([{ id: 'm9' }]);
    spies.markFindFirst.mockResolvedValue({ id: 'm8' });

    const result = await datasource.withTaskLock('t1', async (unit) => ({
      latest: await unit.latest('t1'),
      none: await unit.previousTo('t1', '2026-12-24'),
    }));

    expect(result).toEqual({ latest: { id: 'm9' }, none: { id: 'm8' } });
    expect(spies.queryRaw.mock.calls[1][0].sql).toContain('closed_since_rotation');
    expect(spies.queryRaw.mock.calls[1][0].sql).toContain('LIMIT 1');
    expect(spies.markFindFirst).toHaveBeenCalledWith({
      orderBy: { due_date: 'desc' },
      where: { due_date: { lt: new Date('2026-12-24T00:00:00.000Z') }, task_id: 't1' },
    });
  });

  it('SHOULD read the marks of one task in the range AND every mark when ONCE', async () => {
    const datasource = await setup();

    spies.markFindMany.mockResolvedValue([]);
    await datasource.findTaskMarks({
      from: '2026-01-01',
      once: false,
      taskId: 't1',
      to: '2026-12-31',
    });
    await datasource.findTaskMarks({
      from: '2026-01-01',
      once: true,
      taskId: 't1',
      to: '2026-12-31',
    });

    const range = {
      due_date: {
        gte: new Date('2026-01-01T00:00:00.000Z'),
        lte: new Date('2026-12-31T00:00:00.000Z'),
      },
    };

    expect(spies.markFindMany.mock.calls[0][0].where).toEqual({ OR: [range], task_id: 't1' });
    expect(spies.markFindMany.mock.calls[1][0].where).toEqual({
      OR: [range, { task_id: 't1' }],
      task_id: 't1',
    });
  });

  it('SHOULD read the report marks in ONE statement with seven scalar columns', async () => {
    const datasource = await setup();

    spies.markFindMany.mockResolvedValue([]);
    await datasource.findReportMarks({ from: '2025-12-25', taskIds: ['t1'], to: '2026-12-31' });

    expect(spies.markFindMany).toHaveBeenCalledTimes(1);
    expect(spies.markFindMany).toHaveBeenCalledWith({
      orderBy: [{ task_id: 'asc' }, { due_date: 'asc' }],
      select: {
        done_by_id: true,
        done_on: true,
        due_date: true,
        status: true,
        task_id: true,
        turn_user_id: true,
        weight: true,
      },
      where: {
        due_date: {
          gte: new Date('2025-12-25T00:00:00.000Z'),
          lte: new Date('2026-12-31T00:00:00.000Z'),
        },
        task_id: { in: ['t1'] },
      },
    });
  });

  it('SHOULD read the mark summaries in ONE statement with four scalar columns', async () => {
    const datasource = await setup();

    spies.markFindMany.mockResolvedValue([]);
    await datasource.findMarkSummaries({ from: '2025-12-25', routineId: 'r1' });

    expect(spies.markFindMany).toHaveBeenCalledTimes(1);
    expect(spies.markFindMany).toHaveBeenCalledWith({
      orderBy: [{ task_id: 'asc' }, { due_date: 'asc' }],
      select: { done_on: true, due_date: true, status: true, task_id: true },
      where: {
        due_date: { gte: new Date('2025-12-25T00:00:00.000Z') },
        task: { routine_id: 'r1' },
      },
    });
  });

  it('SHOULD lock the task row before any other call inside the same transaction', async () => {
    const datasource = await setup();

    spies.markCount.mockResolvedValue(1);
    spies.markUpsert.mockResolvedValue({ id: 'm1' });

    await datasource.withTaskLock('t1', async (unit) => {
      await unit.countDoneInRange('t1', '2026-12-21', '2026-12-27', '2026-12-21');

      return unit.upsert(write);
    });

    expect(order).toEqual(['transaction', 'lock', 'count', 'upsert']);
    expect(spies.queryRaw.mock.calls[0][0].join('?')).toContain('FOR UPDATE');
  });

  it('SHOULD count the other DONE marks of the week excluding the due date', async () => {
    const datasource = await setup();

    spies.markCount.mockResolvedValue(2);

    await expect(
      datasource.withTaskLock('t1', async (unit) =>
        unit.countDoneInRange('t1', '2026-12-21', '2026-12-27', '2026-12-23'),
      ),
    ).resolves.toBe(2);
    expect(spies.markCount).toHaveBeenCalledWith({
      where: {
        due_date: {
          gte: new Date('2026-12-21T00:00:00.000Z'),
          lte: new Date('2026-12-27T00:00:00.000Z'),
          not: new Date('2026-12-23T00:00:00.000Z'),
        },
        status: 'DONE',
        task_id: 't1',
      },
    });
  });

  it('SHOULD upsert by the unique key AND update every field on replace', async () => {
    const datasource = await setup();

    spies.markUpsert.mockResolvedValue({ id: 'm1' });
    await datasource.withTaskLock('t1', async (unit) => unit.upsert(write));

    const call = spies.markUpsert.mock.calls[0][0];

    expect(call.where).toEqual({
      task_id_due_date: { due_date: new Date('2026-12-21T00:00:00.000Z'), task_id: 't1' },
    });
    expect(call.update).toEqual({
      done_by_id: null,
      done_on: new Date('2026-12-21T00:00:00.000Z'),
      marked_at: write.markedAt,
      marked_by_id: 'u1',
      note: null,
      points: null,
      skip_reason: 'later',
      skip_reason_key: 'NO_TIME',
      status: 'SKIPPED',
      weight: 4,
    });
    expect(call.create).toMatchObject({
      id: 'm1',
      status: 'SKIPPED',
      task_id: 't1',
      turn_user_id: null,
      weight: 4,
    });
  });

  it('SHOULD write the turn on create AND rewrite it on replace only when the write carries one', async () => {
    const datasource = await setup();

    spies.markUpsert.mockResolvedValue({ id: 'm1' });
    await datasource.withTaskLock('t1', async (unit) =>
      unit.upsert({ ...write, turnUserId: 'u9' }),
    );

    expect(spies.markUpsert.mock.calls[0][0].create).toMatchObject({ turn_user_id: 'u9' });
    expect(spies.markUpsert.mock.calls[0][0].update).toMatchObject({ turn_user_id: 'u9' });
    expect(Object.keys(spies.markUpsert.mock.calls[0][0].update)).toContain('turn_user_id');
  });

  it('SHOULD clear the skip fields when a skip becomes a DONE', async () => {
    const datasource = await setup();

    spies.markUpsert.mockResolvedValue({ id: 'm1' });
    await datasource.withTaskLock('t1', async (unit) =>
      unit.upsert({
        ...write,
        doneById: 'u1',
        skipReason: null,
        skipReasonKey: null,
        status: 'DONE',
      } as RoutineMarkWrite),
    );

    expect(spies.markUpsert.mock.calls[0][0].update).toMatchObject({
      done_by_id: 'u1',
      skip_reason: null,
      skip_reason_key: null,
    });
  });

  it('SHOULD report whether a delete removed a row AND find by the unique key', async () => {
    const datasource = await setup();

    spies.markDeleteMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
    spies.markFindUnique.mockResolvedValue(null);

    await expect(
      datasource.withTaskLock('t1', async (unit) => unit.delete('t1', '2026-12-21')),
    ).resolves.toBe(true);
    await expect(
      datasource.withTaskLock('t1', async (unit) => unit.delete('t1', '2026-12-21')),
    ).resolves.toBe(false);
    await expect(
      datasource.withTaskLock('t1', async (unit) => unit.find('t1', '2026-12-21')),
    ).resolves.toBeNull();
    expect(spies.markDeleteMany).toHaveBeenCalledWith({
      where: { due_date: new Date('2026-12-21T00:00:00.000Z'), task_id: 't1' },
    });
  });

  it('SHOULD count the marks of a routine AND of each task with grouped queries', async () => {
    const datasource = await setup();

    spies.markCount.mockResolvedValue(5);
    spies.markGroupBy.mockResolvedValue([
      { _count: { _all: 3 }, task_id: 't1' },
      { _count: { _all: 2 }, task_id: 't2' },
    ]);

    await expect(datasource.countByRoutine('r1')).resolves.toBe(5);
    await expect(datasource.countByTasks('r1')).resolves.toEqual([
      { count: 3, taskId: 't1' },
      { count: 2, taskId: 't2' },
    ]);
    expect(spies.markGroupBy).toHaveBeenCalledTimes(1);
  });

  it('SHOULD read a task with its routine for a mark', async () => {
    const datasource = await setup();

    spies.taskFindUnique.mockResolvedValue({ id: 't1' });
    await expect(datasource.findTaskForMark('t1')).resolves.toEqual({ id: 't1' });
    expect(spies.taskFindUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 't1' } }),
    );
  });

  it('SHOULD sum the done weights with ONE raw query keyed by the family AND the range', async () => {
    const datasource = await setup();

    spies.queryRaw.mockResolvedValue([{ doneById: 'u1', marks: 2, taskId: 't1', weight: 3 }]);

    await expect(
      datasource.sumDoneWeights({ familyId: 'f1', from: '2026-12-21', to: '2026-12-27' }),
    ).resolves.toEqual([{ doneById: 'u1', marks: 2, taskId: 't1', weight: 3 }]);
    expect(spies.queryRaw).toHaveBeenCalledTimes(1);

    const [strings, ...values] = spies.queryRaw.mock.calls[0];
    const text = (strings as string[]).join('?');

    expect(text).toContain('COALESCE(m."weight", t."weight")');
    expect(text).toContain('GROUP BY');
    expect(text).toContain(`m."status" = 'DONE'`);
    expect(values).toEqual(['f1', '2026-12-21', '2026-12-27']);
  });

  it('SHOULD close the OPEN requests that hold the occurrence on either side as EXPIRED / MARKED', async () => {
    const datasource = await setup();

    spies.requestUpdateMany.mockResolvedValue({ count: 2 });

    await expect(
      datasource.withTaskLock('t1', async (unit) => unit.expireOpenRequests('t1', '2026-12-24')),
    ).resolves.toBe(2);

    const call = spies.requestUpdateMany.mock.calls[0][0];

    expect(call.data).toMatchObject({ resolution: 'MARKED', status: 'EXPIRED' });
    expect(call.where).toEqual({
      OR: [
        { due_date: new Date('2026-12-24T00:00:00.000Z'), task_id: 't1' },
        { swap_due_date: new Date('2026-12-24T00:00:00.000Z'), swap_task_id: 't1' },
      ],
      status: 'OPEN',
    });
  });

  it('SHOULD read the override of the occurrence by its composite key', async () => {
    const datasource = await setup();

    spies.overrideFindUnique.mockResolvedValue({ user_id: 'u2' });

    await expect(
      datasource.withTaskLock('t1', async (unit) => unit.findOverride('t1', '2026-12-24')),
    ).resolves.toEqual({ user_id: 'u2' });
    expect(spies.overrideFindUnique).toHaveBeenCalledWith({
      where: {
        task_id_due_date: { due_date: new Date('2026-12-24T00:00:00.000Z'), task_id: 't1' },
      },
    });
  });

  it('SHOULD insert the skipped marks of a batch with ONE createManyAndReturn (spec 179)', async () => {
    const datasource = await setup();
    const second = { ...write, dueDate: '2026-12-22', id: 'm2', turnUserId: 'u2' };

    spies.markCreateMany.mockResolvedValue([{ id: 'm1' }, { id: 'm2' }]);

    await expect(
      datasource.withTaskLock('t1', async (unit) => unit.createMany([write, second])),
    ).resolves.toEqual([{ id: 'm1' }, { id: 'm2' }]);
    expect(spies.markCreateMany).toHaveBeenCalledTimes(1);

    const data = spies.markCreateMany.mock.calls[0][0].data;

    expect(data).toHaveLength(2);
    expect(data[1]).toMatchObject({
      done_by_id: null,
      due_date: new Date('2026-12-22T00:00:00.000Z'),
      id: 'm2',
      marked_by_id: 'u1',
      status: 'SKIPPED',
      task_id: 't1',
      turn_user_id: 'u2',
    });
    expect(spies.markUpsert).not.toHaveBeenCalled();
  });

  it('SHOULD close the OPEN requests of every date of a batch with ONE update (spec 179)', async () => {
    const datasource = await setup();

    spies.requestUpdateMany.mockResolvedValue({ count: 3 });

    await expect(
      datasource.withTaskLock('t1', async (unit) =>
        unit.expireOpenRequestsOn('t1', ['2026-12-22', '2026-12-23']),
      ),
    ).resolves.toBe(3);
    expect(spies.requestUpdateMany).toHaveBeenCalledTimes(1);

    const call = spies.requestUpdateMany.mock.calls[0][0];
    const days = [new Date('2026-12-22T00:00:00.000Z'), new Date('2026-12-23T00:00:00.000Z')];

    expect(call.data).toMatchObject({ resolution: 'MARKED', status: 'EXPIRED' });
    expect(call.where).toEqual({
      OR: [
        { due_date: { in: days }, task_id: 't1' },
        { swap_due_date: { in: days }, swap_task_id: 't1' },
      ],
      status: 'OPEN',
    });
  });

  it('SHOULD read the marks AND the overrides of the dates with one query each (spec 179)', async () => {
    const datasource = await setup();

    spies.markFindMany.mockResolvedValue([{ id: 'm1' }]);
    spies.overrideFindMany.mockResolvedValue([{ user_id: 'u2' }]);

    await expect(
      datasource.withTaskLock('t1', async (unit) => [
        await unit.findMany('t1', ['2026-12-22']),
        await unit.findOverrides('t1', ['2026-12-22']),
      ]),
    ).resolves.toEqual([[{ id: 'm1' }], [{ user_id: 'u2' }]]);
    expect(spies.markFindMany).toHaveBeenCalledWith({
      where: { due_date: { in: [new Date('2026-12-22T00:00:00.000Z')] }, task_id: 't1' },
    });
    expect(spies.overrideFindMany).toHaveBeenCalledTimes(1);
  });
});

describe('the expense row of a mark (spec 188)', () => {
  it('SHOULD store and clear the row a DONE mark created by the unique key of the mark', async () => {
    const datasource = await setup();

    await datasource.withTaskLock('t1', async (unit) => {
      await unit.setExpenseRow('t1', '2026-12-21', 'row-1');
      await unit.setExpenseRow('t1', '2026-12-21', null);
    });

    expect(spies.markUpdateMany).toHaveBeenNthCalledWith(1, {
      data: { expense_row_id: 'row-1' },
      where: { due_date: new Date('2026-12-21T00:00:00.000Z'), task_id: 't1' },
    });
    expect(spies.markUpdateMany).toHaveBeenNthCalledWith(2, {
      data: { expense_row_id: null },
      where: { due_date: new Date('2026-12-21T00:00:00.000Z'), task_id: 't1' },
    });
  });
});
