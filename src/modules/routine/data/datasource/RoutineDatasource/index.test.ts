import { Prisma } from '@db/client';
import { RoutineErrorCode } from '@routine/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { setup, spies } from './index.mocks';

const owners = [
  { owner: OwnerType.USER, ownerId: 'u1' },
  { owner: OwnerType.FAMILY, ownerId: 'fam-1' },
];
const unique = new Prisma.PrismaClientKnownRequestError('unique', {
  clientVersion: 'test',
  code: 'P2002',
});

describe('RoutineDatasource', () => {
  it('SHOULD list a page with ONE raw query', async () => {
    const datasource = await setup();

    spies.queryRaw.mockResolvedValue([{ id: 'r-1', sort_key: 'house' }]);

    await expect(
      datasource.listPage({
        archived: false,
        cursor: { id: 'r-0', key: 'cozinha' },
        limit: 51,
        owners,
      }),
    ).resolves.toEqual([{ id: 'r-1', sort_key: 'house' }]);
    expect(spies.queryRaw).toHaveBeenCalledTimes(1);
  });

  it('SHOULD list the archived page without a cursor', async () => {
    const datasource = await setup();

    spies.queryRaw.mockResolvedValue([]);

    await datasource.listPage({ archived: true, cursor: null, limit: 51, owners });

    expect(spies.queryRaw).toHaveBeenCalledTimes(1);
  });

  it('SHOULD count the active AND archived routines with one raw query', async () => {
    const datasource = await setup();

    spies.queryRaw.mockResolvedValue([{ archived: false, count: 2 }]);

    await expect(datasource.countByOwners(owners)).resolves.toEqual([
      { archived: false, count: 2 },
    ]);
  });

  it('SHOULD read the summaries once, AND none for no ids', async () => {
    const datasource = await setup();

    spies.queryRaw.mockResolvedValue([{ routine_id: 'r-1' }]);

    await expect(datasource.findSummaries(['r-1'])).resolves.toEqual([{ routine_id: 'r-1' }]);
    await expect(datasource.findSummaries([])).resolves.toEqual([]);
    expect(spies.queryRaw).toHaveBeenCalledTimes(1);
  });

  it('SHOULD check the names with the same accent insensitive expression', async () => {
    const datasource = await setup();

    spies.queryRaw.mockResolvedValueOnce([{ id: 'r-1' }]).mockResolvedValueOnce([]);

    await expect(datasource.existsRoutineName(OwnerType.USER, 'u1', 'House', 'r-2')).resolves.toBe(
      true,
    );
    await expect(datasource.existsTaskName('r-1', 'Trash')).resolves.toBe(false);
  });

  it('SHOULD create a routine with the creator', async () => {
    const datasource = await setup();

    spies.routineCreate.mockResolvedValue({ id: 'r-1' });

    await expect(
      datasource.createRoutine(
        {
          color: '#4F5BD5',
          description: null,
          icon: 'clock-outline',
          name: 'House',
          owner: OwnerType.USER,
          ownerId: 'u1',
        },
        'u1',
      ),
    ).resolves.toEqual({ id: 'r-1' });
    expect(spies.routineCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({ creator_id: 'u1', name: 'House', owner_id: 'u1' }),
    });
  });

  it('SHOULD map a unique violation to ROUTINE_NAME_TAKEN AND TASK_NAME_TAKEN', async () => {
    const datasource = await setup();

    spies.routineCreate.mockRejectedValue(unique);
    spies.routineUpdate.mockRejectedValue(unique);
    spies.taskCreate.mockRejectedValue(unique);
    spies.taskUpdate.mockRejectedValue(unique);

    const write = {
      assigneeIds: [],
      endDate: null,
      frequency: { kind: 'ONCE' as never },
      name: 'Trash',
      notes: null,
      startDate: '2026-12-21',
      time: { kind: 'ANY' as never },
    };

    await expect(
      datasource.createRoutine(
        {
          color: '#4F5BD5',
          description: null,
          icon: 'x',
          name: 'A',
          owner: OwnerType.USER,
          ownerId: 'u1',
        },
        'u1',
      ),
    ).rejects.toMatchObject({ code: RoutineErrorCode.ROUTINE_NAME_TAKEN });
    await expect(datasource.updateRoutine('r-1', { name: 'A' })).rejects.toMatchObject({
      code: RoutineErrorCode.ROUTINE_NAME_TAKEN,
    });
    await expect(datasource.createTask('r-1', write, 'u1')).rejects.toMatchObject({
      code: RoutineErrorCode.TASK_NAME_TAKEN,
    });
    await expect(datasource.updateTask('t-1', { name: 'A' })).rejects.toMatchObject({
      code: RoutineErrorCode.TASK_NAME_TAKEN,
    });
  });

  it('SHOULD rethrow an unknown error untouched', async () => {
    const datasource = await setup();
    const failure = new Error('db down');

    spies.routineUpdate.mockRejectedValue(failure);

    await expect(datasource.updateRoutine('r-1', { name: 'A' })).rejects.toBe(failure);
  });

  it('SHOULD create a task with its assignees AND the encoded columns', async () => {
    const datasource = await setup();

    spies.taskCreate.mockResolvedValue({ id: 't-1' });

    await datasource.createTask(
      'r-1',
      {
        assigneeIds: ['u1'],
        endDate: '2027-01-01',
        frequency: {
          interval: 1,
          kind: 'INTERVAL' as never,
          unit: 'WEEK' as never,
          weekdays: [1, 3, 5],
        },
        name: 'Trash',
        notes: null,
        startDate: '2026-12-21',
        time: { kind: 'EXACT' as never, time: '20:00' },
      },
      'u1',
    );

    expect(spies.taskCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          assignees: { create: [{ user_id: 'u1' }] },
          end_date: new Date('2027-01-01T00:00:00.000Z'),
          routine_id: 'r-1',
          weekdays: 21,
        }),
      }),
    );
  });

  it('SHOULD replace the assignees in full on a task update AND skip untouched fields', async () => {
    const datasource = await setup();

    spies.taskUpdate.mockResolvedValue({ id: 't-1' });

    await datasource.updateTask('t-1', { assigneeIds: ['u2'], endDate: null });

    expect(spies.taskUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          assignees: { create: [{ user_id: 'u2' }], deleteMany: {} },
          end_date: null,
        },
      }),
    );
  });

  it('SHOULD archive a task AND a routine', async () => {
    const datasource = await setup();
    const at = new Date();

    spies.taskUpdate.mockResolvedValue({});
    spies.routineUpdate.mockResolvedValue({});

    await datasource.updateTask('t-1', { archivedAt: at });
    await datasource.updateRoutine('r-1', {
      archivedAt: null,
      color: '#000000',
      description: null,
      icon: 'x',
    });

    expect(spies.taskUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ data: { archived_at: at } }),
    );
    expect(spies.routineUpdate).toHaveBeenCalledWith({
      data: { archived_at: null, color: '#000000', description: null, icon: 'x' },
      where: { id: 'r-1' },
    });
  });

  it('SHOULD move a routine AND rewrite every assignee in one transaction', async () => {
    const datasource = await setup();

    spies.routineUpdate.mockResolvedValue({ id: 'r-1' });
    spies.taskFindMany.mockResolvedValue([{ id: 't-1' }, { id: 't-2' }]);

    await expect(datasource.moveRoutine('r-1', OwnerType.FAMILY, 'fam-1', 'u1')).resolves.toEqual({
      id: 'r-1',
    });
    expect(spies.assigneeDeleteMany).toHaveBeenCalledWith({
      where: { task_id: { in: ['t-1', 't-2'] } },
    });
    expect(spies.assigneeCreateMany).toHaveBeenCalledWith({
      data: [
        { task_id: 't-1', user_id: 'u1' },
        { task_id: 't-2', user_id: 'u1' },
      ],
    });
  });

  it('SHOULD map a unique violation on a move to ROUTINE_NAME_TAKEN', async () => {
    const datasource = await setup();

    spies.routineUpdate.mockRejectedValue(unique);

    await expect(
      datasource.moveRoutine('r-1', OwnerType.FAMILY, 'fam-1', 'u1'),
    ).rejects.toMatchObject({ code: RoutineErrorCode.ROUTINE_NAME_TAKEN });
  });

  it('SHOULD delete a routine AND answer how many tasks went with it', async () => {
    const datasource = await setup();

    spies.taskCount.mockResolvedValue(3);

    await expect(datasource.deleteRoutine('r-1')).resolves.toBe(3);
    expect(spies.routineDelete).toHaveBeenCalledWith({ where: { id: 'r-1' } });
  });

  it('SHOULD delete a task, by owner AND the assignees of a member', async () => {
    const datasource = await setup();

    spies.routineDeleteMany.mockResolvedValue({ count: 2 });
    spies.assigneeDeleteMany.mockResolvedValue({ count: 4 });

    await datasource.deleteTask('t-1');

    await expect(datasource.deleteByOwner(OwnerType.USER, 'u1')).resolves.toBe(2);
    await expect(datasource.deleteAssigneesByMember('fam-1', 'u2')).resolves.toBe(4);
    expect(spies.taskDelete).toHaveBeenCalledWith({ where: { id: 't-1' } });
    expect(spies.assigneeDeleteMany).toHaveBeenCalledWith({
      where: { task: { routine: { owner: 'FAMILY', owner_id: 'fam-1' } }, user_id: 'u2' },
    });
  });

  it('SHOULD count AND read single rows', async () => {
    const datasource = await setup();

    spies.routineCount.mockResolvedValue(5);
    spies.taskCount.mockResolvedValue(6);
    spies.routineFindUnique.mockResolvedValue({ id: 'r-1' });
    spies.taskFindUnique.mockResolvedValue({ id: 't-1' });
    spies.taskFindMany.mockResolvedValue([{ id: 't-1' }]);

    await expect(datasource.countActiveRoutines(OwnerType.USER, 'u1')).resolves.toBe(5);
    await expect(datasource.countActiveTasks('r-1')).resolves.toBe(6);
    await expect(datasource.findRoutineById('r-1')).resolves.toEqual({ id: 'r-1' });
    await expect(datasource.findTaskById('t-1')).resolves.toEqual({ id: 't-1' });
    await expect(datasource.findTasksByRoutine('r-1', 100)).resolves.toEqual([{ id: 't-1' }]);
    await expect(datasource.findArchivedTasks('r-1', 50)).resolves.toEqual([{ id: 't-1' }]);
  });
});
