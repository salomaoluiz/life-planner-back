import { Test } from '@nestjs/testing';

import { RoutineService } from '@api/routine/v1/routine.service';
import { GetFamilyMembersUseCase } from '@family/application/use-case/GetFamilyMembersUseCase';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { GetCategoryIconsUseCase } from '@finance/application/use-case/GetCategoryIconsUseCase';
import { GetNotificationPreferencesUseCase } from '@notification/application/use-case/GetNotificationPreferencesUseCase';
import { CreateRoutineTaskUseCase } from '@routine/application/use-case/CreateRoutineTaskUseCase';
import { CreateRoutineUseCase } from '@routine/application/use-case/CreateRoutineUseCase';
import { DeleteRoutineTaskUseCase } from '@routine/application/use-case/DeleteRoutineTaskUseCase';
import { DeleteRoutineUseCase } from '@routine/application/use-case/DeleteRoutineUseCase';
import { DeleteTaskMarkUseCase } from '@routine/application/use-case/DeleteTaskMarkUseCase';
import { GetRoutineBalanceUseCase } from '@routine/application/use-case/GetRoutineBalanceUseCase';
import { GetRoutineByIdUseCase } from '@routine/application/use-case/GetRoutineByIdUseCase';
import { GetRoutineDayUseCase } from '@routine/application/use-case/GetRoutineDayUseCase';
import { ListRoutinesUseCase } from '@routine/application/use-case/ListRoutinesUseCase';
import { SetTaskMarkUseCase } from '@routine/application/use-case/SetTaskMarkUseCase';
import { UpdateRoutineTaskUseCase } from '@routine/application/use-case/UpdateRoutineTaskUseCase';
import { UpdateRoutineUseCase } from '@routine/application/use-case/UpdateRoutineUseCase';
import {
  rotationOf,
  routineFixture,
  taskFixture,
} from '@routine/domain/entity/mocks/routine.fixture';
import { dayTaskFixture, markFixture } from '@routine/domain/entity/mocks/routineTaskMark.fixture';
import { RoutineAssignmentMode } from '@routine/domain/enum';
import { FindUsersByIdsUseCase } from '@user/application/use-case/FindUsersByIdsUseCase';

const spies = {
  balance: jest.fn(),
  createRoutine: jest.fn(),
  createTask: jest.fn(),
  day: jest.fn(),
  deleteMark: jest.fn(),
  deleteRoutine: jest.fn(),
  deleteTask: jest.fn(),
  families: jest.fn(),
  getRoutine: jest.fn(),
  icons: jest.fn(),
  list: jest.fn(),
  members: jest.fn(),
  preferences: jest.fn(),
  setMark: jest.fn(),
  updateRoutine: jest.fn(),
  updateTask: jest.fn(),
  users: jest.fn(),
};
const owners = [
  { archived: undefined, owner: 'USER', ownerId: 'user-1' },
  { archived: true, owner: 'FAMILY', ownerId: 'fam-1' },
];
async function setup(): Promise<RoutineService> {
  jest.resetAllMocks();
  spies.families.mockResolvedValue([{ archived: true, familyId: 'fam-1', name: 'Family One' }]);
  spies.preferences.mockResolvedValue({ preferences: { timeZone: 'Asia/Tokyo' } });

  const module = await Test.createTestingModule({
    providers: [
      RoutineService,
      { provide: ListRoutinesUseCase, useValue: { execute: spies.list } },
      { provide: GetRoutineByIdUseCase, useValue: { execute: spies.getRoutine } },
      { provide: CreateRoutineUseCase, useValue: { execute: spies.createRoutine } },
      { provide: UpdateRoutineUseCase, useValue: { execute: spies.updateRoutine } },
      { provide: DeleteRoutineUseCase, useValue: { execute: spies.deleteRoutine } },
      { provide: CreateRoutineTaskUseCase, useValue: { execute: spies.createTask } },
      { provide: UpdateRoutineTaskUseCase, useValue: { execute: spies.updateTask } },
      { provide: DeleteRoutineTaskUseCase, useValue: { execute: spies.deleteTask } },
      { provide: GetUserFamilyAccessUseCase, useValue: { execute: spies.families } },
      { provide: GetFamilyMembersUseCase, useValue: { execute: spies.members } },
      { provide: GetCategoryIconsUseCase, useValue: { execute: spies.icons } },
      { provide: GetRoutineDayUseCase, useValue: { execute: spies.day } },
      { provide: SetTaskMarkUseCase, useValue: { execute: spies.setMark } },
      { provide: DeleteTaskMarkUseCase, useValue: { execute: spies.deleteMark } },
      { provide: GetNotificationPreferencesUseCase, useValue: { execute: spies.preferences } },
      { provide: GetRoutineBalanceUseCase, useValue: { execute: spies.balance } },
      { provide: FindUsersByIdsUseCase, useValue: { execute: spies.users } },
    ],
  }).compile();

  return module.get(RoutineService);
}
function summary(overrides = {}) {
  return {
    ...routineFixture(overrides),
    assigneeIds: [],
    readOnly: false,
    taskCount: 2,
    taskPreview: ['A', 'B'],
  };
}

describe('RoutineService', () => {
  it('SHOULD list with the readable owners AND map the owner name (family name, "" for personal)', async () => {
    const service = await setup();

    spies.list.mockResolvedValue({
      counts: { active: 2, archived: 0 },
      items: [
        summary(),
        { ...summary({ id: 'r-2', owner: 'FAMILY', ownerId: 'fam-1' }), readOnly: true },
      ],
      nextCursor: 'next',
    });

    const page = await service.list('user-1', { archived: false });

    expect(spies.list).toHaveBeenCalledWith({ accessibleOwners: owners, archived: false });
    expect(page.items[0].owner).toEqual({ id: 'user-1', name: '', type: 'USER' });
    expect(page.items[1]).toMatchObject({
      owner: { id: 'fam-1', name: 'Family One', type: 'FAMILY' },
      readOnly: true,
    });
    expect(page).toMatchObject({ counts: { active: 2, archived: 0 }, nextCursor: 'next' });
  });

  it('SHOULD map the detail (dates as ISO strings)', async () => {
    const service = await setup();
    const archivedAt = new Date('2026-12-01T00:00:00.000Z');

    spies.getRoutine.mockResolvedValue({
      archivedTasks: [{ archivedAt, id: 't-9', name: 'Old' }],
      item: { ...summary(), markCount: 6 },
      tasks: [{ ...taskFixture({ archivedAt }), markCount: 6 }],
    });

    const detail = await service.get('user-1', 'routine-1');

    expect(detail.archivedTasks).toEqual([
      { archivedAt: '2026-12-01T00:00:00.000Z', id: 't-9', name: 'Old' },
    ]);
    expect(detail.tasks[0]).toMatchObject({
      archivedAt: '2026-12-01T00:00:00.000Z',
      frequency: { kind: 'INTERVAL', unit: 'WEEK', weekdays: [1, 3, 5] },
      time: { kind: 'EXACT', time: '20:00' },
    });
    expect(detail.item).toMatchObject({ archivedAt: null, markCount: 6 });
    expect(detail.tasks[0].markCount).toBe(6);
  });

  it('SHOULD read the icon catalog only when an icon is sent', async () => {
    const service = await setup();

    spies.createRoutine.mockResolvedValue(summary());
    spies.updateRoutine.mockResolvedValue(summary());
    spies.icons.mockResolvedValue([{ name: 'home' }, { name: 'dog' }]);

    await service.create('user-1', { name: 'House' });
    expect(spies.icons).not.toHaveBeenCalled();

    await service.create('user-1', { icon: 'home', name: 'House' });
    expect(spies.createRoutine).toHaveBeenLastCalledWith(
      expect.objectContaining({ iconCatalog: ['home', 'dog'], userId: 'user-1' }),
    );

    await service.update('user-1', 'r-1', { icon: 'dog' });
    expect(spies.updateRoutine).toHaveBeenCalledWith(
      expect.objectContaining({ iconCatalog: ['home', 'dog'], id: 'r-1' }),
    );
  });

  it('SHOULD resolve the joined members of a family for a task write', async () => {
    const service = await setup();

    spies.createTask.mockResolvedValue(taskFixture());
    spies.updateTask.mockResolvedValue(taskFixture());
    spies.members.mockResolvedValue([
      { status: 'JOINED', userId: 'user-1' },
      { status: 'PENDING', userId: 'user-2' },
      { status: 'JOINED', userId: null },
      { status: 'JOINED', userId: 'user-3' },
    ]);

    await service.createTask('user-1', 'routine-1', { name: 'Trash' });
    await service.updateTask('user-1', 'task-1', { name: 'Trash' });

    const create = spies.createTask.mock.calls[0][0];
    const update = spies.updateTask.mock.calls[0][0];

    expect(create).toMatchObject({ routineId: 'routine-1', userId: 'user-1' });
    await expect(create.loadMemberIds('fam-1')).resolves.toEqual(['user-1', 'user-3']);
    expect(update).toMatchObject({ taskId: 'task-1' });
    expect(spies.members).toHaveBeenCalledWith({ familyId: 'fam-1', userId: 'user-1' });
    await expect(update.loadMemberIds('fam-1')).resolves.toEqual(['user-1', 'user-3']);
  });

  it('SHOULD map archivedAt of routine and task to ISO strings when archived', async () => {
    const service = await setup();
    const archivedAt = new Date('2026-01-02T03:04:05.000Z');

    spies.createRoutine.mockResolvedValue(routineFixture({ archivedAt }));
    spies.createTask.mockResolvedValue(taskFixture({ archivedAt }));

    const routine = await service.create('user-1', { name: 'House' });
    const task = await service.createTask('user-1', 'routine-1', { name: 'Trash' });

    expect(routine.item.archivedAt).toBe('2026-01-02T03:04:05.000Z');
    expect(task.item.archivedAt).toBe('2026-01-02T03:04:05.000Z');
  });

  it('SHOULD answer no members when the family is unreadable', async () => {
    const service = await setup();

    spies.createTask.mockResolvedValue(taskFixture());
    spies.members.mockRejectedValue(new Error('404'));

    await service.createTask('user-1', 'routine-1', {});

    await expect(spies.createTask.mock.calls[0][0].loadMemberIds('fam-9')).resolves.toEqual([]);
  });

  it('SHOULD pass the deletes with the readable owners', async () => {
    const service = await setup();

    await service.delete('user-1', 'r-1');
    await service.deleteTask('user-1', 't-1');

    expect(spies.deleteRoutine).toHaveBeenCalledWith({ accessibleOwners: owners, id: 'r-1' });
    expect(spies.deleteTask).toHaveBeenCalledWith({ accessibleOwners: owners, taskId: 't-1' });
  });

  it('SHOULD build the day with the clock of the preference zone AND map the occurrences', async () => {
    const service = await setup();
    const task = dayTaskFixture({ assigneeIds: ['user-2'], id: 'task-1' });
    const mark = markFixture({ doneById: null, markedById: null, taskId: 'task-1' });

    spies.day.mockResolvedValue({
      date: '2026-12-21',
      items: [{ dueDate: '2026-12-21', mark, state: 'DONE', task, week: null }],
      previous: [
        { dueDate: '2026-12-20', mark: null, state: 'OVERDUE', task, week: { done: 1, target: 2 } },
      ],
      routines: new Map([['routine-1', { ...task.routine, readOnly: true }]]),
      summary: { done: 1, due: 1, skipped: 0 },
      upcoming: [],
      weekGoals: [],
    });

    const day = await service.day('user-1', { ownerId: 'user-1' });
    const input = spies.day.mock.calls[0][0];

    expect(input).toEqual(expect.objectContaining({ accessibleOwners: owners, ownerId: 'user-1' }));
    expect(input.clock.today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(Object.keys(input.clock).sort()).toEqual(['minutes', 'today']);
    expect(day.timeZone).toBe('Asia/Tokyo');
    expect(day.today).toBe(input.clock.today);
    expect(day.routines['routine-1']).toEqual({
      color: '#4F5BD5',
      icon: 'clock-outline',
      name: 'House',
      owner: { id: 'user-1', name: '', type: 'USER' },
      readOnly: true,
    });
    expect(day.items[0]).toMatchObject({
      mark: {
        doneById: null,
        markedAt: '2026-12-21T12:00:00.000Z',
        markedById: null,
        status: 'DONE',
      },
      routineId: 'routine-1',
      task: { assigneeIds: ['user-2'], frequencyKind: 'INTERVAL', name: 'Take out the trash' },
      taskId: 'task-1',
    });
    expect(day.previous[0]).toMatchObject({
      mark: null,
      state: 'OVERDUE',
      week: { done: 1, target: 2 },
    });
  });

  it('SHOULD fall back to the default zone for an invalid preference', async () => {
    const service = await setup();

    spies.preferences.mockResolvedValue({ preferences: { timeZone: 'Mars/Base' } });
    spies.day.mockResolvedValue({
      date: '2026-12-21',
      items: [],
      previous: [],
      routines: new Map(),
      summary: { done: 0, due: 0, skipped: 0 },
      upcoming: [],
      weekGoals: [],
    });

    await expect(service.day('user-1', {})).resolves.toMatchObject({
      timeZone: 'America/Sao_Paulo',
    });
  });

  it('SHOULD write a mark with the clock, the members loader AND the caller', async () => {
    const service = await setup();

    spies.setMark.mockResolvedValue({
      dueDate: '2026-12-21',
      mark: markFixture(),
      state: 'DONE',
      task: dayTaskFixture(),
      week: null,
    });
    spies.members.mockResolvedValue([{ status: 'JOINED', userId: 'user-2' }]);

    const result = await service.setMark('user-1', 'task-1', '2026-12-21', { status: 'DONE' });
    const input = spies.setMark.mock.calls[0][0];

    expect(input).toEqual(
      expect.objectContaining({
        accessibleOwners: owners,
        dueDate: '2026-12-21',
        status: 'DONE',
        taskId: 'task-1',
        userId: 'user-1',
      }),
    );
    expect(Object.keys(input.clock).sort()).toEqual(['minutes', 'today']);
    await expect(input.loadMemberIds('fam-1')).resolves.toEqual(['user-2']);
    expect(result.item).toMatchObject({ state: 'DONE', taskId: 'task-1' });
  });

  it('SHOULD undo a mark with the readable owners', async () => {
    const service = await setup();

    await service.deleteMark('user-1', 'task-1', '2026-12-21');

    expect(spies.deleteMark).toHaveBeenCalledWith({
      accessibleOwners: owners,
      dueDate: '2026-12-21',
      taskId: 'task-1',
    });
  });

  describe('rotation (spec 175)', () => {
    const rotating = taskFixture({
      assigneeIds: [],
      assignmentMode: RoutineAssignmentMode.ROTATION,
      rotation: rotationOf(['user-1', 'user-2']),
    });

    it('SHOULD map the rotation view AND assigneeIds [] on a task', async () => {
      const service = await setup();

      spies.createTask.mockResolvedValue(rotating);

      const result = await service.createTask('user-1', 'routine-1', { name: 'Trash' });

      expect(result.item).toMatchObject({
        assigneeIds: [],
        assignmentMode: 'ROTATION',
        rotation: {
          anchorDate: '2026-12-21',
          anchorPosition: 0,
          memberIds: ['user-1', 'user-2'],
          unit: 'OCCURRENCE',
        },
      });
    });

    it('SHOULD map an ASSIGNEES task without rotation', async () => {
      const service = await setup();

      spies.createTask.mockResolvedValue(taskFixture());

      const result = await service.createTask('user-1', 'routine-1', { name: 'Trash' });

      expect(result.item).toMatchObject({ assignmentMode: 'ASSIGNEES', rotation: null });
    });

    it('SHOULD pass the clock of the preference zone to the task writes AND ignore a client clock', async () => {
      const service = await setup();

      spies.createTask.mockResolvedValue(taskFixture());
      spies.updateTask.mockResolvedValue(taskFixture());

      await service.createTask('user-1', 'routine-1', {
        clock: { minutes: 1, today: '2000-01-01' },
      });
      await service.updateTask('user-1', 'task-1', { rotation: null });

      for (const spy of [spies.createTask, spies.updateTask]) {
        const { clock } = spy.mock.calls[0][0];

        expect(Object.keys(clock).sort()).toEqual(['minutes', 'today']);
        expect(clock.today).not.toBe('2000-01-01');
      }

      expect(spies.updateTask.mock.calls[0][0].rotation).toBeNull();
    });

    it('SHOULD map the turn, the next turn AND the former member (null) on the day', async () => {
      const service = await setup();
      const task = dayTaskFixture({ ...rotating, id: 'task-1' });
      const mark = markFixture({ taskId: 'task-1', turnUserId: null });

      spies.day.mockResolvedValue({
        date: '2026-12-21',
        items: [
          {
            dueDate: '2026-12-21',
            mark: null,
            rotationNext: { date: '2026-12-23', userId: 'user-2' },
            state: 'PENDING',
            task,
            turnUserId: 'user-1',
            week: null,
          },
          {
            dueDate: '2026-12-21',
            mark,
            rotationNext: null,
            state: 'DONE',
            task,
            turnUserId: null,
            week: null,
          },
        ],
        previous: [],
        routines: new Map([['routine-1', { ...task.routine, readOnly: false }]]),
        summary: { done: 1, due: 2, skipped: 0 },
        upcoming: [],
        weekGoals: [],
      });

      const day = await service.day('user-1', {});

      expect(day.items[0]).toMatchObject({
        task: {
          assignmentMode: 'ROTATION',
          rotationNext: { date: '2026-12-23', userId: 'user-2' },
          rotationUnit: 'OCCURRENCE',
        },
        turnUserId: 'user-1',
      });
      expect(day.items[1]).toMatchObject({ mark: { turnUserId: null }, turnUserId: null });
    });
  });

  describe('balance (spec 176)', () => {
    it('SHOULD pass the viewer, the clock AND the joined members with names only (no e-mail)', async () => {
      const service = await setup();

      spies.members.mockResolvedValue([
        { email: 'one@example.com', status: 'JOINED', userId: 'user-1' },
        { email: 'two@example.com', status: 'JOINED', userId: 'user-2' },
        { email: 'three@example.com', status: 'PENDING', userId: 'user-3' },
      ]);
      spies.users.mockResolvedValue([
        { email: 'one@example.com', id: 'user-1', name: 'One' },
        { email: 'two@example.com', id: 'user-2', name: 'Two' },
      ]);
      spies.balance.mockResolvedValue({ members: [] });

      await service.balance('user-1', { familyId: 'fam-1', week: '2026-12-21' });

      expect(spies.users).toHaveBeenCalledWith({ ids: ['user-1', 'user-2'] });

      const input = spies.balance.mock.calls[0][0];

      expect(input).toMatchObject({
        accessibleOwners: [
          { owner: 'USER', ownerId: 'user-1' },
          { archived: true, owner: 'FAMILY', ownerId: 'fam-1' },
        ],
        familyId: 'fam-1',
        members: [
          { name: 'One', userId: 'user-1' },
          { name: 'Two', userId: 'user-2' },
        ],
        userId: 'user-1',
        week: '2026-12-21',
      });
      expect(Object.keys(input.clock).sort()).toEqual(['minutes', 'today']);
      expect(JSON.stringify(input)).not.toContain('@');
    });

    it('SHOULD send an empty name when the user record is missing AND no members for an unreadable family', async () => {
      const service = await setup();

      spies.members.mockResolvedValueOnce([{ status: 'JOINED', userId: 'user-1' }]);
      spies.users.mockResolvedValue([]);
      spies.balance.mockResolvedValue({});
      await service.balance('user-1', { familyId: 'fam-1' });
      expect(spies.balance.mock.calls[0][0].members).toEqual([{ name: '', userId: 'user-1' }]);

      spies.members.mockRejectedValue(new Error('404'));
      await service.balance('user-1', { familyId: 'fam-9' });
      expect(spies.balance.mock.calls[1][0].members).toEqual([]);
    });

    it('SHOULD let the 403 of the use case through', async () => {
      const service = await setup();

      spies.members.mockResolvedValue([]);
      spies.users.mockResolvedValue([]);
      spies.balance.mockRejectedValue(new Error('403'));

      await expect(service.balance('user-1', { familyId: 'fam-9' })).rejects.toThrow('403');
    });

    it('SHOULD map the weight of a task AND of a mark', async () => {
      const service = await setup();

      spies.createTask.mockResolvedValue(taskFixture({ weight: 4 }));
      spies.setMark.mockResolvedValue({
        dueDate: '2026-12-21',
        mark: markFixture({ weight: 4 }),
        rotationNext: null,
        state: 'DONE',
        task: dayTaskFixture(),
        turnUserId: null,
        week: null,
      });

      expect((await service.createTask('user-1', 'routine-1', {})).item.weight).toBe(4);
      expect(
        (await service.setMark('user-1', 'task-1', '2026-12-21', { status: 'DONE' })).item.mark
          ?.weight,
      ).toBe(4);
    });
  });
});
