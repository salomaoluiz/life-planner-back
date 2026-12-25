import { Test } from '@nestjs/testing';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { RoutineMarkRepository } from './index';

const datasource = {
  countByRoutine: jest.fn(),
  countByTasks: jest.fn(),
  findDayTasks: jest.fn(),
  findMaintenanceMarks: jest.fn(),
  findMarks: jest.fn(),
  findMarkSummaries: jest.fn(),
  findReportMarks: jest.fn(),
  findTaskForMark: jest.fn(),
  findTaskMarks: jest.fn(),
  findTimedTasks: jest.fn(),
  findWeekTasks: jest.fn(),
  sumDoneWeights: jest.fn(),
  withTaskLock: jest.fn(),
};
const at = new Date('2026-12-21T10:00:00.000Z');
const routineRow = {
  archived_at: null,
  color: '#4F5BD5',
  created_at: at,
  creator_id: 'u1',
  description: null,
  icon: 'clock-outline',
  id: 'r-1',
  name: 'House',
  owner: 'USER',
  owner_id: 'u1',
  updated_at: at,
};
const taskRow = {
  archived_at: null,
  assignees: [{ user_id: 'u2' }],
  assignment_mode: 'ASSIGNEES',
  created_at: at,
  creator_id: 'u1',
  day_period: null,
  end_date: null,
  frequency_interval: null,
  frequency_kind: 'ONCE',
  frequency_unit: null,
  id: 't-1',
  name: 'Trash',
  notes: null,
  rotation: null,
  routine_id: 'r-1',
  start_date: new Date('2026-12-21T00:00:00.000Z'),
  stock_items: [],
  stock_mode: 'AUTO',
  time_kind: 'ANY',
  time_of_day: null,
  times_per_week: null,
  updated_at: at,
  weekdays: null,
  weight: 2,
};
const markRow = {
  created_at: at,
  done_by_id: null,
  done_on: new Date('2026-12-21T00:00:00.000Z'),
  due_date: new Date('2026-12-21T00:00:00.000Z'),
  id: 'm-1',
  marked_at: at,
  marked_by_id: 'u1',
  skip_reason: null,
  skip_reason_key: null,
  status: 'DONE',
  task_id: 't-1',
  updated_at: at,
};

async function setup(): Promise<RoutineMarkRepository> {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [RoutineMarkRepository, { provide: 'IRoutineMarkDatasource', useValue: datasource }],
  }).compile();

  return module.get(RoutineMarkRepository);
}

describe('RoutineMarkRepository', () => {
  it('SHOULD map the week tasks with the archived flag of the routine (spec 178)', async () => {
    const repository = await setup();

    datasource.findWeekTasks.mockResolvedValue([
      {
        ...taskRow,
        archived_at: at,
        routine: { ...routineRow, archived_at: at, owner: 'FAMILY', owner_id: 'f1' },
      },
    ]);

    const [task] = await repository.findWeekTasks([{ owner: OwnerType.FAMILY, ownerId: 'f1' }]);

    expect(datasource.findWeekTasks).toHaveBeenCalledWith([{ owner: 'FAMILY', ownerId: 'f1' }]);
    expect(task).toMatchObject({ archivedAt: at, id: 't-1', routine: { archived: true } });
  });

  it('SHOULD map the timed tasks and pass the input through (spec 180)', async () => {
    const repository = await setup();
    const input = { from: '2026-12-23', routineId: 'r-1', to: '2026-12-25' };

    datasource.findTimedTasks.mockResolvedValue([
      { ...taskRow, routine: { ...routineRow, owner: 'FAMILY', owner_id: 'f1' } },
    ]);

    const [task] = await repository.findTimedTasks(input);

    expect(datasource.findTimedTasks).toHaveBeenCalledWith(input);
    expect(task).toMatchObject({ id: 't-1', routine: { ownerId: 'f1', ownerType: 'FAMILY' } });
  });

  it('SHOULD map the day tasks with the routine fields', async () => {
    const repository = await setup();

    datasource.findDayTasks.mockResolvedValue([
      { ...taskRow, routine: { ...routineRow, owner: 'FAMILY', owner_id: 'f1' } },
    ]);

    const [task] = await repository.findDayTasks([{ owner: OwnerType.FAMILY, ownerId: 'f1' }]);

    expect(task).toMatchObject({
      assigneeIds: ['u2'],
      id: 't-1',
      routine: {
        archived: false,
        color: '#4F5BD5',
        id: 'r-1',
        name: 'House',
        ownerId: 'f1',
        ownerType: 'FAMILY',
      },
    });
  });

  it('SHOULD map marks, counts AND the task with its routine', async () => {
    const repository = await setup();

    datasource.findMarks.mockResolvedValue([markRow]);
    datasource.countByTasks.mockResolvedValue([{ count: 3, taskId: 't-1' }]);
    datasource.countByRoutine.mockResolvedValue(3);
    datasource.findTaskForMark.mockResolvedValueOnce({ ...taskRow, routine: routineRow });
    datasource.findTaskForMark.mockResolvedValueOnce(null);

    await expect(
      repository.findMarks({ from: 'a', onceTaskIds: [], taskIds: ['t-1'], to: 'b' }),
    ).resolves.toMatchObject([{ dueDate: '2026-12-21', id: 'm-1', status: 'DONE', taskId: 't-1' }]);
    await expect(repository.countByTasks('r-1')).resolves.toEqual(new Map([['t-1', 3]]));
    await expect(repository.countByRoutine('r-1')).resolves.toBe(3);
    await expect(repository.findTaskForMark('t-1')).resolves.toMatchObject({
      routine: { id: 'r-1' },
      task: { id: 't-1' },
    });
    await expect(repository.findTaskForMark('x')).resolves.toBeNull();
  });

  it('SHOULD map the history reads (summaries to days, task marks to entities)', async () => {
    const repository = await setup();

    datasource.findMarkSummaries.mockResolvedValue([
      {
        done_on: new Date('2026-12-21T00:00:00.000Z'),
        due_date: new Date('2026-12-22T00:00:00.000Z'),
        status: 'DONE',
        task_id: 't-1',
      },
    ]);
    datasource.findTaskMarks.mockResolvedValue([markRow]);

    await expect(repository.findMarkSummaries({ from: 'a', routineId: 'r-1' })).resolves.toEqual([
      { doneOn: '2026-12-21', dueDate: '2026-12-22', status: 'DONE', taskId: 't-1' },
    ]);
    await expect(
      repository.findTaskMarks({ from: 'a', once: false, taskId: 't-1', to: 'b' }),
    ).resolves.toMatchObject([{ id: 'm-1' }]);
  });

  it('SHOULD map the report marks AND skip the query without tasks', async () => {
    const repository = await setup();

    datasource.findReportMarks.mockResolvedValue([
      {
        done_by_id: 'u-1',
        done_on: new Date('2026-12-21T00:00:00.000Z'),
        due_date: new Date('2026-12-22T00:00:00.000Z'),
        status: 'DONE',
        task_id: 't-1',
        turn_user_id: null,
        weight: 3,
      },
    ]);

    await expect(
      repository.findReportMarks({ from: 'a', taskIds: ['t-1'], to: 'b' }),
    ).resolves.toEqual([
      {
        doneById: 'u-1',
        doneOn: '2026-12-21',
        dueDate: '2026-12-22',
        status: 'DONE',
        taskId: 't-1',
        turnUserId: null,
        weight: 3,
      },
    ]);
    datasource.findReportMarks.mockClear();
    await expect(repository.findReportMarks({ from: 'a', taskIds: [], to: 'b' })).resolves.toEqual(
      [],
    );
    expect(datasource.findReportMarks).not.toHaveBeenCalled();
  });

  it('SHOULD hand the work a transaction that maps rows to entities', async () => {
    const repository = await setup();
    const unit = {
      countDoneInRange: jest.fn().mockResolvedValue(1),
      delete: jest.fn().mockResolvedValue(true),
      find: jest.fn().mockResolvedValueOnce(markRow).mockResolvedValueOnce(null),
      upsert: jest.fn().mockResolvedValue(markRow),
    };

    datasource.withTaskLock.mockImplementation(async (_id: string, work: (u: unknown) => unknown) =>
      work(unit),
    );

    const result = await repository.withTaskLock('t-1', async (tx) => ({
      count: await tx.countDoneInRange('t-1', 'a', 'b', 'c'),
      deleted: await tx.delete('t-1', 'c'),
      found: await tx.find('t-1', 'c'),
      missing: await tx.find('t-1', 'd'),
      upserted: await tx.upsert({} as never),
    }));

    expect(result).toMatchObject({ count: 1, deleted: true, missing: null });
    expect(result.found).toMatchObject({ id: 'm-1' });
    expect(result.upserted).toMatchObject({ doneOn: '2026-12-21' });
  });

  it('SHOULD map the batch calls of the transaction (spec 179)', async () => {
    const repository = await setup();
    const overrideRow = {
      changed_at: at,
      changed_by_id: 'u1',
      due_date: new Date('2026-12-21T00:00:00.000Z'),
      previous_user_id: 'u2',
      reason: null,
      request_id: null,
      source: 'ADMIN',
      task_id: 't-1',
      user_id: 'u3',
    };
    const unit = {
      createMany: jest.fn().mockResolvedValue([markRow]),
      expireOpenRequestsOn: jest.fn().mockResolvedValue(2),
      findMany: jest.fn().mockResolvedValue([markRow]),
      findOverrides: jest.fn().mockResolvedValue([overrideRow]),
    };

    datasource.withTaskLock.mockImplementation(async (_id: string, work: (u: unknown) => unknown) =>
      work(unit),
    );

    const result = await repository.withTaskLock('t-1', async (tx) => ({
      created: await tx.createMany([{ id: 'm-1' } as never]),
      expired: await tx.expireOpenRequestsOn('t-1', ['2026-12-21']),
      marks: await tx.findMany('t-1', ['2026-12-21']),
      overrides: await tx.findOverrides('t-1', ['2026-12-21']),
    }));

    expect(result.created).toMatchObject([{ doneOn: '2026-12-21', id: 'm-1' }]);
    expect(result.marks).toMatchObject([{ dueDate: '2026-12-21', id: 'm-1' }]);
    expect(result.expired).toBe(2);
    expect(result.overrides).toMatchObject([
      { dueDate: '2026-12-21', previousUserId: 'u2', taskId: 't-1', userId: 'u3' },
    ]);
    expect(unit.expireOpenRequestsOn).toHaveBeenCalledWith('t-1', ['2026-12-21']);
  });

  it('SHOULD read the family tasks through the one joined day query', async () => {
    const repository = await setup();

    datasource.findDayTasks.mockResolvedValue([
      { ...taskRow, routine: { ...routineRow, owner: 'FAMILY', owner_id: 'f1' } },
    ]);

    const tasks = await repository.findFamilyTasks('f1');

    expect(datasource.findDayTasks).toHaveBeenCalledTimes(1);
    expect(datasource.findDayTasks).toHaveBeenCalledWith([{ owner: 'FAMILY', ownerId: 'f1' }]);
    expect(tasks[0]).toMatchObject({ id: 't-1', weight: 2 });
  });

  it('SHOULD cast the counts AND weights of the done weight rows to numbers', async () => {
    const repository = await setup();

    datasource.sumDoneWeights.mockResolvedValue([
      { doneById: 'u1', marks: '2', taskId: 't-1', weight: '3' },
    ]);

    await expect(
      repository.sumDoneWeights({ familyId: 'f1', from: '2026-12-21', to: '2026-12-27' }),
    ).resolves.toEqual([{ doneById: 'u1', marks: 2, taskId: 't-1', weight: 3 }]);
    expect(datasource.sumDoneWeights).toHaveBeenCalledWith({
      familyId: 'f1',
      from: '2026-12-21',
      to: '2026-12-27',
    });
  });

  it('SHOULD map the room of a day task AND leave it null without one (spec 185)', async () => {
    const repository = await setup();
    const room = { color: '#C2410C', icon: 'x', id: 'room-1', name: 'Kitchen', position: 0 };

    datasource.findDayTasks.mockResolvedValue([
      { ...taskRow, room, routine: { ...routineRow, owner: 'FAMILY', owner_id: 'f1' } },
      { ...taskRow, id: 't-2', room: null, routine: routineRow },
    ]);

    const [withRoom, without] = await repository.findDayTasks([
      { owner: OwnerType.FAMILY, ownerId: 'f1' },
    ]);

    expect(withRoom.room).toEqual(room);
    expect(without.room).toBeNull();
  });

  it('SHOULD give the closed count only to the latest-mark rows of findMarks (spec 185)', async () => {
    const repository = await setup();
    const input = {
      floatingTaskIds: ['t-1'],
      from: '2026-12-14',
      onceTaskIds: [],
      taskIds: ['t-1'],
      to: '2026-12-28',
    };

    datasource.findMarks.mockResolvedValue([
      { ...markRow, closed_since_rotation: null, note: null },
      { ...markRow, closed_since_rotation: 2, id: 'm-2', note: 'x' },
    ]);

    const [plain, latest] = await repository.findMarks(input);

    expect(datasource.findMarks).toHaveBeenCalledWith(input);
    expect(plain).not.toHaveProperty('closedSinceRotation');
    expect(latest).toMatchObject({ closedSinceRotation: 2, id: 'm-2', note: 'x' });
  });

  it('SHOULD sort the maintenance rows into the window, the latest and the latest DONE per task', async () => {
    const repository = await setup();

    datasource.findMaintenanceMarks.mockResolvedValue([
      { ...markRow, closed_since_rotation: null, kind: 'WINDOW', note: null },
      { ...markRow, closed_since_rotation: 1, id: 'm-2', kind: 'LATEST', note: null },
      { ...markRow, closed_since_rotation: null, id: 'm-3', kind: 'LAST_DONE', note: null },
    ]);

    const result = await repository.findMaintenanceMarks({
      from: '2026-10-18',
      taskIds: ['t-1'],
      to: '2026-12-24',
    });

    expect(result.window.map((mark) => mark.id)).toEqual(['m-1']);
    expect(result.latest.get('t-1')).toMatchObject({ closedSinceRotation: 1, id: 'm-2' });
    expect(result.lastDone.get('t-1')?.id).toBe('m-3');
  });

  it('SHOULD read the latest AND the previous mark inside the task lock (spec 185)', async () => {
    const repository = await setup();
    const unit = {
      latest: jest.fn().mockResolvedValueOnce({ ...markRow, closed_since_rotation: 3, note: null }),
      previousTo: jest.fn().mockResolvedValueOnce(null),
    };

    datasource.withTaskLock.mockImplementation(async (_id, work) => work(unit));

    const result = await repository.withTaskLock('t-1', async (marks) => ({
      latest: await marks.latest('t-1'),
      previous: await marks.previousTo('t-1', '2026-12-21'),
    }));

    expect(result.latest).toMatchObject({ closedSinceRotation: 3, taskId: 't-1' });
    expect(result.previous).toBeNull();
    expect(unit.previousTo).toHaveBeenCalledWith('t-1', '2026-12-21');
  });
});
