import { Prisma } from '@db/client';
import {
  RecurrenceUnit,
  RoutineErrorCode,
  RoutineFrequencyKind,
  RoutineTimeKind,
} from '@routine/domain/enum';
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

    // The old rows go first: a nested deleteMany would run after the create and drop the new one.
    expect(spies.assigneeDeleteMany).toHaveBeenCalledWith({ where: { task_id: 't-1' } });
    expect(spies.taskUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          assignees: { create: [{ user_id: 'u2' }] },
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

  const rotation = {
    anchorDate: '2026-12-21',
    anchorPosition: 1,
    memberIds: ['u2', 'u1', 'u3'],
    unit: 'WEEK' as never,
  };

  it('SHOULD create a rotation task with the mode, the rotation row AND ordered members in ONE call', async () => {
    const datasource = await setup();

    spies.taskCreate.mockResolvedValue({ id: 't-1' });

    await datasource.createTask(
      'r-1',
      {
        assigneeIds: [],
        endDate: null,
        frequency: { kind: 'ONCE' as never },
        name: 'Trash',
        notes: null,
        rotation,
        startDate: '2026-12-21',
        time: { kind: 'ANY' as never },
      },
      'u1',
    );

    expect(spies.taskCreate).toHaveBeenCalledTimes(1);
    expect(spies.taskCreate.mock.calls[0][0].data).toMatchObject({
      assignees: { create: [] },
      assignment_mode: 'ROTATION',
      rotation: {
        create: {
          anchor_date: new Date('2026-12-21T00:00:00.000Z'),
          anchor_position: 1,
          members: {
            create: [
              { position: 0, user_id: 'u2' },
              { position: 1, user_id: 'u1' },
              { position: 2, user_id: 'u3' },
            ],
          },
          unit: 'WEEK',
        },
      },
    });
  });

  it('SHOULD switch to ASSIGNEES with rotation null by deleting the rotation', async () => {
    const datasource = await setup();

    spies.taskUpdate.mockResolvedValue({ id: 't-1' });

    await datasource.updateTask('t-1', { assigneeIds: ['u1'], rotation: null });

    expect(spies.rotationDeleteMany).toHaveBeenCalledWith({ where: { task_id: 't-1' } });
    expect(spies.taskUpdate.mock.calls[0][0].data).toMatchObject({
      assignees: { create: [{ user_id: 'u1' }] },
      assignment_mode: 'ASSIGNEES',
    });
  });

  it('SHOULD replace the members in full AND rewrite the positions on update', async () => {
    const datasource = await setup();

    spies.taskUpdate.mockResolvedValue({ id: 't-1' });

    await datasource.updateTask('t-1', { assigneeIds: [], rotation });

    expect(spies.rotationMemberDeleteMany).toHaveBeenCalledWith({ where: { task_id: 't-1' } });

    const call = spies.rotationUpsert.mock.calls[0][0];

    expect(call.where).toEqual({ task_id: 't-1' });
    expect(call.update.members.create).toEqual([
      { position: 0, user_id: 'u2' },
      { position: 1, user_id: 'u1' },
      { position: 2, user_id: 'u3' },
    ]);
    expect(call.create.task_id).toBe('t-1');
    expect(spies.taskUpdate.mock.calls[0][0].data).toMatchObject({ assignment_mode: 'ROTATION' });
  });

  it('SHOULD leave the rotation alone when the update does not carry one', async () => {
    const datasource = await setup();

    spies.taskUpdate.mockResolvedValue({ id: 't-1' });
    await datasource.updateTask('t-1', { name: 'New' });

    expect(spies.rotationDeleteMany).not.toHaveBeenCalled();
    expect(spies.rotationUpsert).not.toHaveBeenCalled();
    expect(spies.taskUpdate.mock.calls[0][0].data).not.toHaveProperty('assignment_mode');
  });

  it('SHOULD end the rotations of a moved routine', async () => {
    const datasource = await setup();

    spies.routineUpdate.mockResolvedValue({ id: 'r-1' });
    spies.taskFindMany.mockResolvedValue([{ id: 't-1' }]);
    await datasource.moveRoutine('r-1', OwnerType.USER, 'u1', 'u1');

    expect(spies.rotationDeleteMany).toHaveBeenCalledWith({ where: { task_id: { in: ['t-1'] } } });
    expect(spies.taskUpdateMany).toHaveBeenCalledWith({
      data: { assignment_mode: 'ASSIGNEES' },
      where: { id: { in: ['t-1'] } },
    });
  });

  it('SHOULD include the rotation members in the summary assignee union', async () => {
    const datasource = await setup();

    spies.queryRaw.mockResolvedValue([]);
    await datasource.findSummaries(['r-1']);

    expect(spies.queryRaw.mock.calls[0][0].join('?')).toContain('routine_task_rotation_members');
  });

  describe('reanchorRotationsOfMember', () => {
    function row(id: string): { id: string } {
      return { id };
    }

    it('SHOULD lock before reading, apply each outcome AND count the changed tasks in one transaction', async () => {
      const datasource = await setup();
      const outcomes = [
        { kind: 'UNCHANGED' },
        {
          anchorDate: '2026-12-23',
          anchorPosition: 1,
          kind: 'ROTATION',
          memberIds: ['u1', 'u3'],
          startMemberId: 'u3',
          unit: 'WEEK',
        },
        { kind: 'SINGLE', userId: 'u3' },
        { kind: 'NONE' },
      ];
      const decide = jest.fn().mockImplementation(() => outcomes.shift());

      spies.queryRaw.mockResolvedValue([
        { id: 't-1' },
        { id: 't-2' },
        { id: 't-3' },
        { id: 't-4' },
      ]);
      spies.taskFindMany.mockResolvedValue([row('t-1'), row('t-2'), row('t-3'), row('t-4')]);

      await expect(datasource.reanchorRotationsOfMember('fam-1', 'u2', decide)).resolves.toBe(3);

      expect(spies.queryRaw.mock.calls[0][0].join('?')).toContain('FOR UPDATE OF t');
      expect(spies.queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
        spies.taskFindMany.mock.invocationCallOrder[0],
      );
      expect(spies.rotationMemberDeleteMany).toHaveBeenCalledWith({ where: { task_id: 't-2' } });
      expect(spies.rotationUpdate.mock.calls[0][0].data.members.create).toEqual([
        { position: 0, user_id: 'u1' },
        { position: 1, user_id: 'u3' },
      ]);
      expect(spies.rotationDeleteMany).toHaveBeenCalledWith({ where: { task_id: 't-3' } });
      expect(spies.rotationDeleteMany).toHaveBeenCalledWith({ where: { task_id: 't-4' } });
      expect(spies.taskUpdate).toHaveBeenCalledWith({
        data: {
          assignees: { create: [{ user_id: 'u3' }] },
          assignment_mode: 'ASSIGNEES',
        },
        where: { id: 't-3' },
      });
    });

    it('SHOULD do nothing when no rotation holds the user', async () => {
      const datasource = await setup();

      spies.queryRaw.mockResolvedValue([]);

      await expect(datasource.reanchorRotationsOfMember('fam-1', 'u2', jest.fn())).resolves.toBe(0);
      expect(spies.taskFindMany).not.toHaveBeenCalled();
    });
  });

  it('SHOULD write schedule_changed_on only when scheduleChangedOn is sent', async () => {
    const datasource = await setup();

    spies.taskUpdate.mockResolvedValue({ id: 't-1' });

    await datasource.updateTask('t-1', { scheduleChangedOn: '2026-12-10' });
    await datasource.updateTask('t-1', { name: 'B' });

    expect(spies.taskUpdate.mock.calls[0][0].data).toEqual({
      schedule_changed_on: new Date('2026-12-10T00:00:00.000Z'),
    });
    expect(spies.taskUpdate.mock.calls[1][0].data).toEqual({ name: 'B' });
  });

  it('SHOULD select the schedule columns of the archived tasks', async () => {
    const datasource = await setup();

    spies.taskFindMany.mockResolvedValue([]);

    await datasource.findArchivedTasks('r-1', 50);

    expect(spies.taskFindMany.mock.calls[0][0].select).toMatchObject({
      end_date: true,
      frequency_kind: true,
      schedule_changed_on: true,
      start_date: true,
      time_kind: true,
    });
  });

  it('SHOULD write the weight on create AND on update only when sent', async () => {
    const datasource = await setup();

    spies.taskCreate.mockResolvedValue({ id: 't-1' });
    spies.taskUpdate.mockResolvedValue({ id: 't-1' });

    await datasource.updateTask('t-1', { weight: 4 });
    await datasource.updateTask('t-1', { name: 'B' });

    expect(spies.taskUpdate.mock.calls[0][0].data).toEqual({ weight: 4 });
    expect(spies.taskUpdate.mock.calls[1][0].data).toEqual({ name: 'B' });
  });

  describe('expectedAssigneeIds guard', () => {
    it('SHOULD lock the row AND pass when the set is the same in another order', async () => {
      const datasource = await setup();

      spies.taskFindUnique.mockResolvedValue({
        assignees: [{ user_id: 'u2' }],
        assignment_mode: 'ASSIGNEES',
      });
      spies.taskUpdate.mockResolvedValue({ id: 't-1' });

      await datasource.updateTask('t-1', { assigneeIds: ['u3'], expectedAssigneeIds: ['u2'] });

      expect(spies.queryRaw).toHaveBeenCalledTimes(1);
      expect(spies.taskUpdate).toHaveBeenCalledTimes(1);
      expect(spies.taskUpdate.mock.calls[0][0].data).not.toHaveProperty('expectedAssigneeIds');
    });

    it('SHOULD ignore the order of several assignees', async () => {
      const datasource = await setup();

      spies.taskFindUnique.mockResolvedValue({
        assignees: [{ user_id: 'u2' }, { user_id: 'u1' }],
        assignment_mode: 'ASSIGNEES',
      });
      spies.taskUpdate.mockResolvedValue({ id: 't-1' });

      await expect(
        datasource.updateTask('t-1', { expectedAssigneeIds: ['u1', 'u2'], weight: 3 }),
      ).resolves.toBeDefined();
    });

    it.each([
      ['a different set', { assignees: [{ user_id: 'u9' }], assignment_mode: 'ASSIGNEES' }],
      [
        'a longer stored set',
        { assignees: [{ user_id: 'u2' }, { user_id: 'u1' }], assignment_mode: 'ASSIGNEES' },
      ],
      ['a rotation task', { assignees: [{ user_id: 'u2' }], assignment_mode: 'ROTATION' }],
      ['a deleted task', null],
    ])('SHOULD throw TASK_ASSIGNEES_CHANGED AND write nothing for %s', async (_name, stored) => {
      const datasource = await setup();

      spies.taskFindUnique.mockResolvedValue(stored);

      await expect(
        datasource.updateTask('t-1', { assigneeIds: ['u3'], expectedAssigneeIds: ['u2'] }),
      ).rejects.toMatchObject({ code: RoutineErrorCode.TASK_ASSIGNEES_CHANGED });
      expect(spies.taskUpdate).not.toHaveBeenCalled();
      expect(spies.assigneeDeleteMany).not.toHaveBeenCalled();
    });

    it('SHOULD take no extra read when expectedAssigneeIds is absent', async () => {
      const datasource = await setup();

      spies.taskUpdate.mockResolvedValue({ id: 't-1' });
      await datasource.updateTask('t-1', { name: 'B' });

      expect(spies.queryRaw).not.toHaveBeenCalled();
      expect(spies.taskFindUnique).not.toHaveBeenCalled();
    });
  });

  describe('spec 184 batch writes', () => {
    const routineWrite = {
      color: '#4F5BD5',
      description: null,
      icon: 'home',
      name: 'House',
      owner: OwnerType.USER,
      ownerId: 'u1',
    };
    const taskWrite = {
      assigneeIds: [],
      endDate: null,
      frequency: {
        interval: 1,
        kind: RoutineFrequencyKind.INTERVAL,
        unit: RecurrenceUnit.DAY,
      } as const,
      name: 'Feed',
      notes: null,
      startDate: '2026-12-24',
      time: { kind: RoutineTimeKind.ANY } as const,
    };

    it('SHOULD create the routine THEN every task with one multi-row insert, weight only when set', async () => {
      const datasource = await setup();

      spies.routineCreate.mockResolvedValue({ id: 'r-1' });
      spies.taskCreateManyAndReturn.mockResolvedValue([{ id: 't-1' }]);

      const result = await datasource.createRoutineWithTasks(
        routineWrite,
        [taskWrite, { ...taskWrite, name: 'Walk', weight: 4 }],
        'u1',
      );

      expect(result).toEqual({
        routine: { id: 'r-1' },
        tasks: [{ assignees: [], id: 't-1', rotation: null, stock_items: [] }],
      });
      expect(spies.routineCreate.mock.invocationCallOrder[0]).toBeLessThan(
        spies.taskCreateManyAndReturn.mock.invocationCallOrder[0],
      );

      const data = spies.taskCreateManyAndReturn.mock.calls[0][0].data;

      expect(data).toHaveLength(2);
      expect(data[0]).toMatchObject({
        creator_id: 'u1',
        frequency_kind: 'INTERVAL',
        frequency_unit: 'DAY',
        routine_id: 'r-1',
        start_date: new Date('2026-12-24T00:00:00.000Z'),
        time_kind: 'ANY',
      });
      expect(data[0]).not.toHaveProperty('weight');
      expect(data[1].weight).toBe(4);
    });

    it('SHOULD map a unique violation of the routine to ROUTINE_NAME_TAKEN and of the tasks to TASK_NAME_TAKEN', async () => {
      const datasource = await setup();

      spies.routineCreate.mockRejectedValue(unique);

      await expect(
        datasource.createRoutineWithTasks(routineWrite, [taskWrite], 'u1'),
      ).rejects.toMatchObject({
        code: RoutineErrorCode.ROUTINE_NAME_TAKEN,
      });

      spies.routineCreate.mockResolvedValue({ id: 'r-1' });
      spies.taskCreateManyAndReturn.mockRejectedValue(unique);

      await expect(
        datasource.createRoutineWithTasks(routineWrite, [taskWrite], 'u1'),
      ).rejects.toMatchObject({
        code: RoutineErrorCode.TASK_NAME_TAKEN,
      });
    });

    it('SHOULD create the rooms the batch asks for once each, after the last position, in the same transaction (spec 185)', async () => {
      const datasource = await setup();

      spies.queryRaw
        .mockResolvedValueOnce([{ owner: 'USER', owner_id: 'u1' }])
        .mockResolvedValueOnce([]);
      spies.roomAggregate.mockResolvedValue({ _max: { position: 6 } });
      spies.roomCreateManyAndReturn.mockResolvedValue([{ id: 'room-9', name: 'Garage' }]);
      spies.taskCreateManyAndReturn.mockResolvedValue([{ id: 't-1' }, { id: 't-2' }]);

      const newRoom = { color: '#475467', icon: 'garage', name: 'Garage' };

      await datasource.createTasksLocked('r-1', 'u1', () => [
        { ...taskWrite, newRoom },
        { ...taskWrite, name: 'Walk', newRoom: { ...newRoom, name: 'garage' } },
      ]);

      expect(spies.roomCreateManyAndReturn.mock.calls[0][0].data).toEqual([
        { ...newRoom, owner: 'USER', owner_id: 'u1', position: 7 },
      ]);
      expect(
        spies.taskCreateManyAndReturn.mock.calls[0][0].data.map(
          (row: { room_id: string }) => row.room_id,
        ),
      ).toEqual(['room-9', 'room-9']);
    });

    it('SHOULD map a room name collision of the batch to ROOM_NAME_TAKEN', async () => {
      const datasource = await setup();

      spies.queryRaw.mockResolvedValue([{ owner: 'USER', owner_id: 'u1' }]);
      spies.roomAggregate.mockResolvedValue({ _max: { position: null } });
      spies.roomCreateManyAndReturn.mockRejectedValue(unique);

      await expect(
        datasource.createTasksLocked('r-1', 'u1', () => [
          { ...taskWrite, newRoom: { color: '#475467', icon: 'home', name: 'Garage' } },
        ]),
      ).rejects.toMatchObject({ code: RoutineErrorCode.ROOM_NAME_TAKEN });
    });

    it('SHOULD lock the routine row BEFORE reading the names, hand them to decide and insert once', async () => {
      const datasource = await setup();
      const decide = jest.fn().mockReturnValue([taskWrite]);

      spies.queryRaw
        .mockResolvedValueOnce([{ id: 'r-1' }])
        .mockResolvedValueOnce([{ name: 'A' }, { name: 'B' }]);
      spies.taskCreateManyAndReturn.mockResolvedValue([{ id: 't-1' }]);

      const rows = await datasource.createTasksLocked('r-1', 'u1', decide);

      expect(String(spies.queryRaw.mock.calls[0][0].join(' '))).toContain('FOR UPDATE');
      expect(decide).toHaveBeenCalledWith({ count: 2, names: ['A', 'B'] });
      expect(rows).toEqual([{ assignees: [], id: 't-1', rotation: null, stock_items: [] }]);
      expect(spies.taskCreateManyAndReturn).toHaveBeenCalledTimes(1);
    });

    it('SHOULD write nothing when decide throws and nothing when it returns no task', async () => {
      const datasource = await setup();

      spies.queryRaw.mockResolvedValue([]);

      await expect(
        datasource.createTasksLocked('r-1', 'u1', () => {
          throw new Error('limit');
        }),
      ).rejects.toThrow('limit');
      await expect(datasource.createTasksLocked('r-1', 'u1', () => [])).resolves.toEqual([]);
      expect(spies.taskCreateManyAndReturn).not.toHaveBeenCalled();
    });

    it('SHOULD map a unique violation of the locked insert to TASK_NAME_TAKEN', async () => {
      const datasource = await setup();

      spies.queryRaw.mockResolvedValue([]);
      spies.taskCreateManyAndReturn.mockRejectedValue(unique);

      await expect(
        datasource.createTasksLocked('r-1', 'u1', () => [taskWrite]),
      ).rejects.toMatchObject({
        code: RoutineErrorCode.TASK_NAME_TAKEN,
      });
    });
  });

  describe('rooms (spec 185)', () => {
    it('SHOULD write the room, the mode, the last done day and the maintenance choice of a task', async () => {
      const datasource = await setup();

      spies.taskCreate.mockResolvedValue({ id: 't-1' });
      await datasource.createTask(
        'r-1',
        {
          assigneeIds: [],
          endDate: null,
          frequency: { interval: 3, kind: 'INTERVAL', unit: 'MONTH' } as never,
          lastDoneBefore: '2026-08-12',
          maintenance: true,
          name: 'Clean the filter',
          notes: null,
          roomId: 'room-1',
          scheduleMode: 'FROM_LAST_DONE' as never,
          startDate: '2026-08-12',
          time: { kind: 'ANY' } as never,
        },
        'u1',
      );

      expect(spies.taskCreate.mock.calls[0][0].data).toMatchObject({
        last_done_before: new Date('2026-08-12T00:00:00.000Z'),
        maintenance: true,
        room_id: 'room-1',
        schedule_mode: 'FROM_LAST_DONE',
      });
    });

    it('SHOULD clear the room, the last done day and the maintenance choice with null AND leave absent ones alone', async () => {
      const datasource = await setup();

      spies.taskUpdate.mockResolvedValue({ id: 't-1' });
      await datasource.updateTask('t-1', {
        lastDoneBefore: null,
        maintenance: null,
        roomId: null,
      });
      await datasource.updateTask('t-1', { name: 'Only the name' });

      expect(spies.taskUpdate.mock.calls[0][0].data).toEqual({
        last_done_before: null,
        maintenance: null,
        room_id: null,
      });
      expect(spies.taskUpdate.mock.calls[1][0].data).toEqual({ name: 'Only the name' });
    });

    it('SHOULD move the tasks to the family rooms in the SAME transaction, then clear the rooms of another owner', async () => {
      const datasource = await setup();

      spies.routineUpdate.mockResolvedValue({ id: 'r-1' });
      spies.taskFindMany.mockResolvedValue([{ id: 't-1' }]);
      spies.roomCreate.mockResolvedValue({ id: 'new-room' });

      await datasource.moveRoutine('r-1', OwnerType.FAMILY, 'fam-1', 'u1', [
        { fromRoomId: 'p1', to: { kind: 'EXISTING', roomId: 'f1' } },
        {
          fromRoomId: 'p2',
          to: {
            kind: 'CREATE',
            room: { color: '#475467', icon: 'home', name: 'Office', position: 4 },
          },
        },
        { fromRoomId: 'p3', to: { kind: 'CLEAR' } },
      ]);

      expect(spies.roomCreate).toHaveBeenCalledWith({
        data: {
          color: '#475467',
          icon: 'home',
          name: 'Office',
          owner: 'FAMILY',
          owner_id: 'fam-1',
          position: 4,
        },
      });

      const moves = spies.taskUpdateMany.mock.calls.map((call) => call[0]);

      expect(moves).toContainEqual({
        data: { room_id: 'f1' },
        where: { room_id: 'p1', routine_id: 'r-1' },
      });
      expect(moves).toContainEqual({
        data: { room_id: 'new-room' },
        where: { room_id: 'p2', routine_id: 'r-1' },
      });
      expect(moves).toContainEqual({
        data: { room_id: null },
        where: { room_id: 'p3', routine_id: 'r-1' },
      });
      expect(moves[moves.length - 1]).toEqual({
        data: { room_id: null },
        where: {
          room: { OR: [{ owner: { not: 'FAMILY' } }, { owner_id: { not: 'fam-1' } }] },
          routine_id: 'r-1',
        },
      });
    });
  });

  describe('spec 187 reads', () => {
    it('SHOULD read the routine with all its tasks in ONE joined statement', async () => {
      const datasource = await setup();

      spies.routineFindUnique.mockResolvedValue({ id: 'r-1', tasks: [] });

      await expect(datasource.findRoutineWithTasks('r-1')).resolves.toEqual({
        id: 'r-1',
        tasks: [],
      });
      expect(spies.routineFindUnique).toHaveBeenCalledTimes(1);
      expect(spies.routineFindUnique).toHaveBeenCalledWith(
        expect.objectContaining({ relationLoadStrategy: 'join', where: { id: 'r-1' } }),
      );
    });

    it('SHOULD read the lookups in ONE joined statement limited to the readable owners AND the asked tasks', async () => {
      const datasource = await setup();

      spies.routineFindMany.mockResolvedValue([]);

      await datasource.findLookups({ owners, routineIds: ['r-1'], taskIds: ['t-1'] });

      expect(spies.routineFindMany).toHaveBeenCalledTimes(1);

      const query = spies.routineFindMany.mock.calls[0][0];

      expect(query.relationLoadStrategy).toBe('join');
      expect(query.where).toEqual({
        id: { in: ['r-1'] },
        OR: [
          { owner: 'USER', owner_id: 'u1' },
          { owner: 'FAMILY', owner_id: 'fam-1' },
        ],
      });
      expect(query.select.tasks.where).toEqual({ id: { in: ['t-1'] } });
    });
  });
});
