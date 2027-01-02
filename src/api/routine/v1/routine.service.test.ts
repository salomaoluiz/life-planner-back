import { BadRequestException } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { RoutineCommentService } from '@api/routine/v1/routine-comment.service';
import { RoutinePointsService } from '@api/routine/v1/routine-points.service';
import { RoutineStockService } from '@api/routine/v1/routine-stock.service';
import { RoutineTaskExpenseService } from '@api/routine/v1/routine-task-expense.service';
import { RoutineTemplateService } from '@api/routine/v1/routine-template.service';
import { RoutineService } from '@api/routine/v1/routine.service';
import { GetFamilyMembersUseCase } from '@family/application/use-case/GetFamilyMembersUseCase';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { CountRoutineRowsUseCase } from '@finance/application/use-case/CountRoutineRowsUseCase';
import { GetCategoryIconsUseCase } from '@finance/application/use-case/GetCategoryIconsUseCase';
import { CreateEventNoticesUseCase } from '@notification/application/use-case/CreateEventNoticesUseCase';
import { FindNotificationUsersUseCase } from '@notification/application/use-case/FindNotificationUsersUseCase';
import { GetNotificationPreferencesUseCase } from '@notification/application/use-case/GetNotificationPreferencesUseCase';
import { AcceptSwapRequestUseCase } from '@routine/application/use-case/AcceptSwapRequestUseCase';
import { CancelSwapRequestUseCase } from '@routine/application/use-case/CancelSwapRequestUseCase';
import { CreateRoutineTaskUseCase } from '@routine/application/use-case/CreateRoutineTaskUseCase';
import { CreateRoutineUseCase } from '@routine/application/use-case/CreateRoutineUseCase';
import { CreateSwapRequestUseCase } from '@routine/application/use-case/CreateSwapRequestUseCase';
import { DeleteRoutineTaskUseCase } from '@routine/application/use-case/DeleteRoutineTaskUseCase';
import { DeleteRoutineUseCase } from '@routine/application/use-case/DeleteRoutineUseCase';
import { DeleteTaskMarkUseCase } from '@routine/application/use-case/DeleteTaskMarkUseCase';
import { GetGoalDaysUseCase } from '@routine/application/use-case/GetGoalDaysUseCase';
import { GetGoalSeriesUseCase } from '@routine/application/use-case/GetGoalSeriesUseCase';
import { GetPointsRequestsToAnswerUseCase } from '@routine/application/use-case/GetPointsRequestsToAnswerUseCase';
import { GetRoutineBalanceUseCase } from '@routine/application/use-case/GetRoutineBalanceUseCase';
import { GetRoutineByIdUseCase } from '@routine/application/use-case/GetRoutineByIdUseCase';
import { GetRoutineDayUseCase } from '@routine/application/use-case/GetRoutineDayUseCase';
import { GetRoutineHomeUseCase } from '@routine/application/use-case/GetRoutineHomeUseCase';
import { GetRoutineMutesUseCase } from '@routine/application/use-case/GetRoutineMutesUseCase';
import { GetRoutineNoticesTodayUseCase } from '@routine/application/use-case/GetRoutineNoticesTodayUseCase';
import { GetRoutineOverdueUseCase } from '@routine/application/use-case/GetRoutineOverdueUseCase';
import { GetRoutinePersonReportUseCase } from '@routine/application/use-case/GetRoutinePersonReportUseCase';
import { GetRoutineReportUseCase } from '@routine/application/use-case/GetRoutineReportUseCase';
import { GetRoutineUpcomingRemindersUseCase } from '@routine/application/use-case/GetRoutineUpcomingRemindersUseCase';
import { GetRoutineWeekUseCase } from '@routine/application/use-case/GetRoutineWeekUseCase';
import { GetSwapOptionsUseCase } from '@routine/application/use-case/GetSwapOptionsUseCase';
import { GetSwapRequestsUseCase } from '@routine/application/use-case/GetSwapRequestsUseCase';
import { GetSwapTaskRefsUseCase } from '@routine/application/use-case/GetSwapTaskRefsUseCase';
import { GetTaskHistoryUseCase } from '@routine/application/use-case/GetTaskHistoryUseCase';
import { GetTaskTurnsUseCase } from '@routine/application/use-case/GetTaskTurnsUseCase';
import { ListRoutinesUseCase } from '@routine/application/use-case/ListRoutinesUseCase';
import { RefuseSwapRequestUseCase } from '@routine/application/use-case/RefuseSwapRequestUseCase';
import { SetGoalDayGoalUseCase } from '@routine/application/use-case/SetGoalDayGoalUseCase';
import { SetOccurrenceOwnerUseCase } from '@routine/application/use-case/SetOccurrenceOwnerUseCase';
import { SetRoutineMuteUseCase } from '@routine/application/use-case/SetRoutineMuteUseCase';
import { SetTaskMarkUseCase } from '@routine/application/use-case/SetTaskMarkUseCase';
import { SkipTaskMarksBatchUseCase } from '@routine/application/use-case/SkipTaskMarksBatchUseCase';
import { UpdateRoutineTaskUseCase } from '@routine/application/use-case/UpdateRoutineTaskUseCase';
import { UpdateRoutineUseCase } from '@routine/application/use-case/UpdateRoutineUseCase';
import {
  rotationOf,
  routineFixture,
  taskFixture,
} from '@routine/domain/entity/mocks/routine.fixture';
import { goalDayFixture } from '@routine/domain/entity/mocks/routineGoal.fixture';
import {
  overrideFixture,
  swapRequestFixture,
} from '@routine/domain/entity/mocks/routineSwap.fixture';
import { dayTaskFixture, markFixture } from '@routine/domain/entity/mocks/routineTaskMark.fixture';
import {
  ReportFilter,
  ReportKind,
  RoutineAssignmentMode,
  RoutineDayPeriod,
  RoutineStockMode,
  RoutineTimeKind,
  RoutineWeekPersonKind,
} from '@routine/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { Database } from '@shared/infra/db/Database';
import { FindUsersByIdsUseCase } from '@user/application/use-case/FindUsersByIdsUseCase';

const spies = {
  accept: jest.fn(),
  balance: jest.fn(),
  cancel: jest.fn(),
  countRows: jest.fn(),
  createEvents: jest.fn(),
  createRoutine: jest.fn(),
  createSwap: jest.fn(),
  createTask: jest.fn(),
  day: jest.fn(),
  deleteMark: jest.fn(),
  deleteRoutine: jest.fn(),
  deleteTask: jest.fn(),
  families: jest.fn(),
  getRoutine: jest.fn(),
  home: jest.fn(),
  icons: jest.fn(),
  list: jest.fn(),
  members: jest.fn(),
  mutes: jest.fn(),
  notices: jest.fn(),
  noticesToday: jest.fn(),
  notificationUsers: jest.fn(),
  options: jest.fn(),
  overdue: jest.fn(),
  personReport: jest.fn(),
  preferences: jest.fn(),
  refs: jest.fn(),
  refuse: jest.fn(),
  report: jest.fn(),
  runInTransaction: jest.fn(),
  setMark: jest.fn(),
  setMute: jest.fn(),
  setOwner: jest.fn(),
  skipBatch: jest.fn(),
  swapRequests: jest.fn(),
  taskHistory: jest.fn(),
  templateCreate: jest.fn(),
  turns: jest.fn(),
  updateRoutine: jest.fn(),
  updateTask: jest.fn(),
  users: jest.fn(),
  week: jest.fn(),
};
// Spec 189: what the reads need of the points (no family with points on by default) and the goal notice.
const pointsSpies = { notifyGoalReached: jest.fn(), toAnswer: jest.fn() };
// Spec 190: the comment counts of the reads, the totals of the detail AND the comment of a mark.
const commentSpies = {
  notifyMarkComment: jest.fn(),
  occurrenceCounts: jest.fn(),
  output: jest.fn(),
  routineTotals: jest.fn(),
};
// Spec 191: the goal days of the reads, the history series and the recompute of today's day.
const goalSpies = { days: jest.fn(), series: jest.fn(), setDayGoal: jest.fn() };
const stockSpies = {
  applyMark: jest.fn(),
  facts: jest.fn(),
  relink: jest.fn(),
  revert: jest.fn(),
  snapshots: jest.fn(),
  syncDemands: jest.fn(),
};
// Spec 188: a task without a plan (the seam never touches finance then).
const expenseSpies = {
  applyMark: jest.fn(),
  applyPlan: jest.fn(),
  applyUndo: jest.fn(),
  beforeMark: jest.fn(),
  endForRoutine: jest.fn(),
  endForTask: jest.fn(),
  plansForTasks: jest.fn(),
  syncAfterTaskWrite: jest.fn(),
  writableTask: jest.fn(),
};
const noStock = {
  consumes: [],
  gestureId: null,
  links: [],
  mode: 'AUTO',
  revertGestureId: null,
  skipped: [],
};
const owners = [
  { archived: undefined, owner: 'USER', ownerId: 'user-1' },
  { archived: true, owner: 'FAMILY', ownerId: 'fam-1' },
];
async function setup(): Promise<RoutineService> {
  jest.resetAllMocks();
  spies.families.mockResolvedValue([{ archived: true, familyId: 'fam-1', name: 'Family One' }]);
  spies.preferences.mockResolvedValue({ preferences: { timeZone: 'Asia/Tokyo' } });
  spies.runInTransaction.mockImplementation(async (work: () => Promise<unknown>) => work());
  spies.refs.mockResolvedValue(new Map());
  spies.notificationUsers.mockResolvedValue([]);
  spies.mutes.mockResolvedValue(new Set());
  spies.countRows.mockResolvedValue({ byTask: {}, total: 0 });
  commentSpies.notifyMarkComment.mockResolvedValue(undefined);
  commentSpies.occurrenceCounts.mockResolvedValue(new Map());
  commentSpies.routineTotals.mockResolvedValue(new Map());
  goalSpies.days.mockResolvedValue(new Map());
  goalSpies.series.mockResolvedValue({ series: null, stored: [] });
  goalSpies.setDayGoal.mockResolvedValue(null);
  pointsSpies.notifyGoalReached.mockResolvedValue(undefined);
  pointsSpies.toAnswer.mockResolvedValue({ families: [], requestsToAnswer: 0 });
  stockSpies.applyMark.mockResolvedValue({ restored: null, results: [] });
  stockSpies.facts.mockResolvedValue(undefined);
  stockSpies.relink.mockResolvedValue([]);
  stockSpies.revert.mockResolvedValue(undefined);
  stockSpies.snapshots.mockResolvedValue(new Map());
  stockSpies.syncDemands.mockResolvedValue(undefined);
  expenseSpies.applyMark.mockResolvedValue({});
  expenseSpies.applyPlan.mockResolvedValue(undefined);
  expenseSpies.applyUndo.mockResolvedValue(undefined);
  expenseSpies.beforeMark.mockResolvedValue({ active: false, openDate: null });
  expenseSpies.endForRoutine.mockResolvedValue(0);
  expenseSpies.endForTask.mockResolvedValue(0);
  expenseSpies.plansForTasks.mockResolvedValue(new Map());
  expenseSpies.syncAfterTaskWrite.mockResolvedValue(undefined);
  spies.deleteMark.mockResolvedValue({
    deleted: true,
    deletedStatus: null,
    expenseRowId: null,
    hadGoal: false,
    nextDueDate: null,
    revertGestureId: null,
  });
  spies.deleteRoutine.mockResolvedValue({ deleted: 0, taskIds: [] });
  spies.deleteTask.mockResolvedValue({ taskIds: [] });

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
      { provide: GetRoutineWeekUseCase, useValue: { execute: spies.week } },
      { provide: GetRoutineOverdueUseCase, useValue: { execute: spies.overdue } },
      { provide: GetRoutineHomeUseCase, useValue: { execute: spies.home } },
      { provide: GetRoutineReportUseCase, useValue: { execute: spies.report } },
      { provide: GetRoutinePersonReportUseCase, useValue: { execute: spies.personReport } },
      { provide: SetTaskMarkUseCase, useValue: { execute: spies.setMark } },
      { provide: DeleteTaskMarkUseCase, useValue: { execute: spies.deleteMark } },
      { provide: GetNotificationPreferencesUseCase, useValue: { execute: spies.preferences } },
      { provide: GetRoutineBalanceUseCase, useValue: { execute: spies.balance } },
      { provide: GetRoutineMutesUseCase, useValue: { execute: spies.mutes } },
      { provide: GetRoutineNoticesTodayUseCase, useValue: { execute: spies.noticesToday } },
      { provide: GetRoutineUpcomingRemindersUseCase, useValue: { execute: spies.notices } },
      { provide: SetRoutineMuteUseCase, useValue: { execute: spies.setMute } },
      { provide: FindUsersByIdsUseCase, useValue: { execute: spies.users } },
      { provide: AcceptSwapRequestUseCase, useValue: { execute: spies.accept } },
      { provide: CancelSwapRequestUseCase, useValue: { execute: spies.cancel } },
      { provide: CreateEventNoticesUseCase, useValue: { execute: spies.createEvents } },
      { provide: CreateSwapRequestUseCase, useValue: { execute: spies.createSwap } },
      { provide: Database, useValue: { runInTransaction: spies.runInTransaction } },
      { provide: FindNotificationUsersUseCase, useValue: { execute: spies.notificationUsers } },
      { provide: GetSwapOptionsUseCase, useValue: { execute: spies.options } },
      { provide: GetSwapRequestsUseCase, useValue: { execute: spies.swapRequests } },
      { provide: GetSwapTaskRefsUseCase, useValue: { execute: spies.refs } },
      { provide: GetTaskHistoryUseCase, useValue: { execute: spies.taskHistory } },
      { provide: GetTaskTurnsUseCase, useValue: { execute: spies.turns } },
      { provide: RefuseSwapRequestUseCase, useValue: { execute: spies.refuse } },
      { provide: SetOccurrenceOwnerUseCase, useValue: { execute: spies.setOwner } },
      { provide: SkipTaskMarksBatchUseCase, useValue: { execute: spies.skipBatch } },
      { provide: RoutineStockService, useValue: stockSpies },
      { provide: RoutineTaskExpenseService, useValue: expenseSpies },
      { provide: RoutineTemplateService, useValue: { createWithTasks: spies.templateCreate } },
      { provide: CountRoutineRowsUseCase, useValue: { execute: spies.countRows } },
      { provide: GetPointsRequestsToAnswerUseCase, useValue: { execute: pointsSpies.toAnswer } },
      {
        provide: RoutinePointsService,
        useValue: { notifyGoalReached: pointsSpies.notifyGoalReached },
      },
      { provide: RoutineCommentService, useValue: { ...commentSpies, loadNames: jest.fn() } },
      { provide: GetGoalDaysUseCase, useValue: { execute: goalSpies.days } },
      { provide: GetGoalSeriesUseCase, useValue: { execute: goalSpies.series } },
      { provide: SetGoalDayGoalUseCase, useValue: { execute: goalSpies.setDayGoal } },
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
  it('SHOULD create a plain routine exactly as before AND hand a body with tasks to the template service (spec 184)', async () => {
    const service = await setup();

    spies.createRoutine.mockResolvedValue(summary());
    spies.templateCreate.mockResolvedValue({ item: { id: 'r-1' }, taskCount: 2 });

    const plain = await service.create('user-1', {
      name: 'House',
      ownerId: 'user-1',
      ownerType: 'USER',
    });
    const withTasks = await service.create('user-1', { name: 'House', tasks: [{ name: 'A' }] });

    expect(Object.keys(plain)).toEqual(['item']);
    expect(spies.templateCreate).toHaveBeenCalledTimes(1);
    expect(spies.templateCreate).toHaveBeenCalledWith('user-1', {
      name: 'House',
      tasks: [{ name: 'A' }],
    });
    expect(withTasks).toEqual({ item: { id: 'r-1' }, taskCount: 2 });
  });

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
      archivedTasks: [
        {
          archivedAt,
          history: { rate30: 75, streak: 3, streakCapped: false },
          id: 't-9',
          name: 'Old',
        },
      ],
      item: { ...summary(), markCount: 6 },
      tasks: [
        {
          ...taskFixture({ archivedAt, scheduleChangedOn: '2026-12-10' }),
          history: { rate30: 80, streak: 4, streakCapped: true },
          markCount: 6,
        },
      ],
    });

    const detail = await service.get('user-1', 'routine-1');

    expect(detail.archivedTasks).toEqual([
      {
        archivedAt: '2026-12-01T00:00:00.000Z',
        history: { rate30: 75, streak: 3 },
        id: 't-9',
        name: 'Old',
      },
    ]);
    expect(detail.tasks[0]).toMatchObject({
      archivedAt: '2026-12-01T00:00:00.000Z',
      frequency: { kind: 'INTERVAL', unit: 'WEEK', weekdays: [1, 3, 5] },
      history: { rate30: 80, streak: 4, streakCapped: true },
      scheduleChangedOn: '2026-12-10',
      time: { kind: RoutineTimeKind.EXACT, time: '20:00' },
    });
    // The time zone of the viewer feeds the streak and the 30 day rate.
    expect(spies.getRoutine).toHaveBeenCalledWith(
      expect.objectContaining({
        clock: { minutes: expect.any(Number), today: expect.any(String) },
        id: 'routine-1',
        timeZone: 'Asia/Tokyo',
      }),
    );
    expect(detail.item).toMatchObject({ archivedAt: null, markCount: 6 });
    expect(detail.tasks[0].markCount).toBe(6);
    expect(detail.muted).toBe(false);
  });

  it('SHOULD add linkedExpenseCount to the routine AND to each task from ONE count call, 0 for a task with no rows (spec 187)', async () => {
    const service = await setup();

    spies.getRoutine.mockResolvedValue({
      archivedTasks: [],
      item: { ...summary(), markCount: 0 },
      tasks: [
        { ...taskFixture({ id: 'task-1' }), history: null, markCount: 0 },
        { ...taskFixture({ id: 'task-2' }), history: null, markCount: 0 },
      ],
    });
    spies.countRows.mockResolvedValue({ byTask: { 'task-1': 2 }, total: 3 });

    const detail = await service.get('user-1', 'routine-1');

    expect(spies.countRows).toHaveBeenCalledTimes(1);
    expect(spies.countRows).toHaveBeenCalledWith({ routineId: 'routine-1' });
    expect(detail.item.linkedExpenseCount).toBe(3);
    expect(detail.tasks.map((task) => task.linkedExpenseCount)).toEqual([2, 0]);
  });

  it('SHOULD say the detail is muted only for the viewer (spec 180 decision 10)', async () => {
    const service = await setup();

    spies.getRoutine.mockResolvedValue({
      archivedTasks: [],
      item: { ...summary(), markCount: 0 },
      tasks: [],
    });
    spies.mutes.mockResolvedValue(new Set(['routine-1|user-1', 'routine-1|user-2']));

    expect((await service.get('user-1', 'routine-1')).muted).toBe(true);
    expect((await service.get('user-3', 'routine-1')).muted).toBe(false);
    expect(spies.mutes).toHaveBeenCalledWith({ routineIds: ['routine-1'] });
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

  it('SHOULD attach the comments of an occurrence ONLY when it has some, from ONE grouped read (spec 190)', async () => {
    const service = await setup();
    const task = dayTaskFixture({ id: 'task-1' });

    spies.day.mockResolvedValue({
      date: '2026-12-21',
      items: [
        { dueDate: '2026-12-21', mark: null, state: 'PENDING', task, week: null },
        { dueDate: '2026-12-22', mark: null, state: 'PENDING', task, week: null },
      ],
      previous: [],
      routines: new Map([['routine-1', { ...task.routine, readOnly: false }]]),
      summary: { done: 0, due: 2, skipped: 0 },
      upcoming: [],
      weekGoals: [],
    });
    commentSpies.occurrenceCounts.mockResolvedValue(
      new Map([['task-1|2026-12-21', { count: 2, unread: true }]]),
    );

    const day = await service.day('user-1', {});

    expect(commentSpies.occurrenceCounts).toHaveBeenCalledTimes(1);
    expect(commentSpies.occurrenceCounts).toHaveBeenCalledWith('user-1', [
      { dueDate: '2026-12-21', personal: true, taskId: 'task-1' },
      { dueDate: '2026-12-22', personal: true, taskId: 'task-1' },
    ]);
    expect(day.items[0].comments).toEqual({ count: 2, unread: true });
    expect(day.items[1]).not.toHaveProperty('comments');
  });

  it('SHOULD answer commentCount on the routine AND on each task of the detail, 0 when none (spec 190)', async () => {
    const service = await setup();

    spies.getRoutine.mockResolvedValue({
      archivedTasks: [],
      item: { ...summary(), markCount: 0 },
      tasks: [
        { ...taskFixture({ id: 'task-1' }), history: null, markCount: 0 },
        { ...taskFixture({ id: 'task-2' }), history: null, markCount: 0 },
      ],
    });
    commentSpies.routineTotals.mockResolvedValue(
      new Map([['routine-1', { routine: 3, tasks: new Map([['task-1', 3]]) }]]),
    );

    const detail = await service.get('user-1', 'routine-1');

    expect(commentSpies.routineTotals).toHaveBeenCalledWith(['routine-1']);
    expect(detail.item.commentCount).toBe(3);
    expect(detail.tasks.map((task) => task.commentCount)).toEqual([3, 0]);
  });

  it('SHOULD notify the comment written with a mark AND answer it (spec 190)', async () => {
    const service = await setup();
    const comment = { authorId: 'user-1', body: 'oi', id: 'c-1', mentions: [] };

    spies.setMark.mockResolvedValue({
      comment,
      dueDate: '2026-12-21',
      mark: markFixture({ turnUserId: 'user-2' }),
      ownerUserId: 'user-3',
      state: 'SKIPPED',
      stock: noStock,
      task: dayTaskFixture(),
      week: null,
    });
    commentSpies.output.mockResolvedValue({ body: 'oi', canEdit: true, id: 'c-1' });

    const result = await service.setMark('user-1', 'task-1', '2026-12-21', {
      comment: { body: 'oi' },
      status: 'SKIPPED',
    });

    expect(commentSpies.notifyMarkComment).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: 'user-1',
        comment,
        occurrenceOwnerId: 'user-2',
        taskName: 'Take out the trash',
      }),
    );
    expect(result.comment).toEqual({ body: 'oi', canEdit: true, id: 'c-1' });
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
      stock: noStock,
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
        stock: noStock,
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

  describe('week (spec 178)', () => {
    const [viewer, other, gone, deleted] = ['user-1', 'user-2', 'user-9', 'user-8'];

    function weekResult(overrides = {}) {
      const task = dayTaskFixture({ id: '11111111-1111-4111-8111-111111111111' });

      return {
        alerts: [],
        days: ['2026-12-21'],
        goals: [
          {
            done: 1,
            missed: null,
            rowUserId: other,
            target: 3,
            task: { ...task, name: 'Weekly' },
          },
        ],
        items: [
          { ...occurrenceOf(task, other), rowUserId: other },
          { ...occurrenceOf(task, deleted), rowUserId: deleted },
        ],
        people: [
          { kind: RoutineWeekPersonKind.VIEWER, userId: viewer },
          { kind: RoutineWeekPersonKind.MEMBER, userId: other },
          { kind: RoutineWeekPersonKind.FORMER_MEMBER, userId: gone },
          { kind: RoutineWeekPersonKind.FORMER_MEMBER, userId: deleted },
        ],
        routines: new Map([[task.routine.id, { ...task.routine, readOnly: false }]]),
        showUnassigned: true,
        today: '2026-12-23',
        week: '2026-12-21',
        ...overrides,
      };
    }
    function occurrenceOf(task: ReturnType<typeof dayTaskFixture>, owner: string) {
      return {
        canRequest: false,
        dueDate: '2026-12-21',
        mark: null,
        override: null,
        ownerUserId: owner,
        request: null,
        rotationNext: null,
        state: 'PENDING',
        task,
        turnUserId: null,
        week: null,
      };
    }

    it('SHOULD return people in FR 3 order with names from ONE users call AND never an e-mail', async () => {
      const service = await setup();

      spies.members.mockResolvedValue([
        { email: 'one@example.com', status: 'JOINED', userId: viewer },
        { email: 'two@example.com', status: 'JOINED', userId: other },
      ]);
      spies.users.mockResolvedValue([
        { email: 'one@example.com', id: viewer, name: 'Zed' },
        { email: 'two@example.com', id: other, name: 'Amy' },
        { email: 'gone@example.com', id: gone, name: 'Bob' },
      ]);
      spies.week.mockResolvedValue(weekResult());

      const result = await service.week(viewer, { week: '2026-12-21' });

      expect(spies.users).toHaveBeenCalledTimes(1);
      expect(result.people).toEqual([
        { kind: 'VIEWER', name: 'Zed', userId: viewer },
        { kind: 'MEMBER', name: 'Amy', userId: other },
        { kind: 'FORMER_MEMBER', name: 'Bob', userId: gone },
      ]);
      expect(JSON.stringify(result)).not.toContain('@');
      expect(result.showUnassigned).toBe(true);
      expect(result.timeZone).toBe('Asia/Tokyo');
      expect(result.weekGoals[0]).toMatchObject({ done: 1, rowUserId: other, target: 3 });
    });

    it('SHOULD leave a deleted user out of people AND move their items to the unassigned row', async () => {
      const service = await setup();

      spies.members.mockResolvedValue([]);
      spies.users.mockResolvedValue([{ id: viewer, name: 'Zed' }]);
      spies.week.mockResolvedValue(weekResult());

      const result = await service.week(viewer, {});

      expect(result.people.map((person) => person.userId)).toEqual([viewer]);
      expect(result.items.map((item) => item.rowUserId)).toEqual([null, null]);
    });

    it('SHOULD load member ids only for the selected family AND pass the query through', async () => {
      const service = await setup();

      spies.members.mockResolvedValue([{ status: 'JOINED', userId: viewer }]);
      spies.users.mockResolvedValue([{ id: viewer, name: 'Zed' }]);
      spies.week.mockResolvedValue(weekResult({ goals: [], items: [], people: [] }));

      await service.week(viewer, { ownerId: viewer, week: '2026-12-14' });
      expect(spies.members).not.toHaveBeenCalled();

      await service.week(viewer, { ownerId: 'fam-1' });
      expect(spies.members).toHaveBeenCalledTimes(1);

      const input = spies.week.mock.calls[1][0];

      expect(input).toMatchObject({ ownerId: 'fam-1', userId: viewer });
      expect(input.memberIdsByFamily.get('fam-1')).toEqual([viewer]);
      expect(spies.week.mock.calls[0][0].week).toBe('2026-12-14');
    });

    it('SHOULD let the 403 of the use case through for an ownerId of another family', async () => {
      const service = await setup();

      spies.week.mockRejectedValue(new Error('403'));

      await expect(service.week(viewer, { ownerId: 'fam-9' })).rejects.toThrow('403');
      expect(spies.members).not.toHaveBeenCalled();
    });
  });

  describe('swap requests (spec 177)', () => {
    // The fixtures expire on 2026-12-25: pin the clock (Date only) so the requests stay open.
    beforeEach(() => {
      jest.useFakeTimers({
        doNotFake: ['nextTick', 'setImmediate', 'setInterval', 'setTimeout', 'queueMicrotask'],
        now: new Date('2026-12-23T13:00:00.000Z'),
      });
    });
    afterEach(() => {
      jest.useRealTimers();
    });

    function ref(taskId: string, taskName: string) {
      return {
        routineId: 'routine-1',
        routineName: 'House',
        taskId,
        taskName,
        time: { kind: RoutineTimeKind.EXACT, time: '20:00' },
        weight: 3,
      };
    }
    function preferences(userId: string, overrides: Record<string, unknown> = {}) {
      return {
        disabledFamilyIds: new Set<string>(),
        preferences: {
          disabledTypes: [],
          locale: 'en-US',
          quietEndMinute: 420,
          quietStartMinute: 1320,
          timeZone: 'America/Sao_Paulo',
          userId,
        },
        ...overrides,
      };
    }

    // `setup` resets every spy, so the shared answers are set after it.
    async function prepare(): Promise<RoutineService> {
      const service = await setup();

      spies.families.mockResolvedValue([
        { archived: false, familyId: 'fam-1', name: 'Family One' },
      ]);
      spies.members.mockResolvedValue([
        { status: 'JOINED', userId: 'user-1' },
        { status: 'JOINED', userId: 'user-2' },
        { status: 'JOINED', userId: 'user-3' },
        { status: 'PENDING', userId: null },
      ]);
      spies.refs.mockResolvedValue(
        new Map([
          ['task-1', ref('task-1', 'Take out the trash')],
          ['task-2', ref('task-2', 'Water the plants')],
        ]),
      );
      spies.users.mockResolvedValue([
        { email: 'a@example.com', id: 'user-1', name: 'Marina' },
        { email: 'b@example.com', id: 'user-2', name: 'Pedro' },
        { email: 'c@example.com', id: 'user-3', name: 'Ana' },
      ]);

      return service;
    }

    it('SHOULD create a request: the shape of the contract with names only, one notice for the target', async () => {
      const service = await prepare();

      spies.createSwap.mockResolvedValue(swapRequestFixture({ targetUserId: 'user-2' }));
      spies.notificationUsers.mockResolvedValue([preferences('user-2')]);

      const { item } = await service.createSwapRequest('user-1', {
        dueDate: '2026-12-25',
        kind: 'PASS' as never,
        targetUserId: 'user-2',
        taskId: 'task-1',
      });

      expect(item).toMatchObject({
        familyId: 'fam-1',
        id: 'request-1',
        kind: 'PASS',
        nobodyLeft: false,
        occurrence: {
          dueDate: '2026-12-25',
          routineName: 'House',
          taskName: 'Take out the trash',
          weight: 3,
        },
        requester: { id: 'user-1', name: 'Marina' },
        resolvedBy: null,
        status: 'OPEN',
        swapOccurrence: null,
        target: { id: 'user-2', name: 'Pedro' },
      });
      expect(JSON.stringify(item)).not.toContain('@');
      expect(spies.runInTransaction).toHaveBeenCalled();

      const sent = spies.createEvents.mock.calls[0][0].events;

      expect(sent).toHaveLength(1);
      expect(sent[0].item).toMatchObject({
        module: 'ROUTINE',
        route: '/routines/today?date=2026-12-25&request=request-1',
        snapshot: {
          actorName: 'Marina',
          requestId: 'request-1',
          swapEvent: 'REQUEST',
          swapKind: 'PASS',
          taskName: 'Take out the trash',
        },
        sourceId: 'request-1:REQUEST',
        state: 'DUE_TODAY',
        type: 'ROUTINE_SWAP',
        userIds: ['user-2'],
      });
      expect(sent[0].item.snapshot.when).toMatch(/20:00$/);
      expect(sent[0].preferences.userId).toBe('user-2');
    });

    it('SHOULD notify every eligible member of an open request but the requester', async () => {
      const service = await prepare();

      spies.createSwap.mockResolvedValue(swapRequestFixture({ targetUserId: null }));
      spies.notificationUsers.mockResolvedValue([preferences('user-2'), preferences('user-3')]);

      await service.createSwapRequest('user-1', {
        dueDate: '2026-12-25',
        kind: 'PASS' as never,
        taskId: 'task-1',
      });

      expect(
        spies.createEvents.mock.calls[0][0].events.map(
          (event: { item: { userIds: string[] } }) => event.item.userIds[0],
        ),
      ).toEqual(['user-2', 'user-3']);
    });

    it('SHOULD word a SWAP notice with both tasks AND skip the recipients who left the type or the family off', async () => {
      const service = await prepare();

      spies.createSwap.mockResolvedValue(
        swapRequestFixture({
          kind: 'SWAP' as never,
          swapDueDate: '2026-12-26',
          swapTaskId: 'task-2',
          targetUserId: null,
        }),
      );
      spies.notificationUsers.mockResolvedValue([
        preferences('user-2'),
        preferences('user-3', { disabledFamilyIds: new Set(['fam-1']) }),
        preferences('user-4', {}),
      ]);
      spies.members.mockResolvedValue([
        { status: 'JOINED', userId: 'user-1' },
        { status: 'JOINED', userId: 'user-2' },
        { status: 'JOINED', userId: 'user-3' },
        { status: 'JOINED', userId: 'user-4' },
      ]);
      spies.notificationUsers.mockResolvedValue([
        preferences('user-2'),
        preferences('user-3', { disabledFamilyIds: new Set(['fam-1']) }),
        {
          ...preferences('user-4'),
          preferences: { ...preferences('user-4').preferences, disabledTypes: ['ROUTINE_SWAP'] },
        },
      ]);

      const { item } = await service.createSwapRequest('user-1', {
        dueDate: '2026-12-25',
        kind: 'SWAP' as never,
        swapDueDate: '2026-12-26',
        swapTaskId: 'task-2',
        targetUserId: 'user-2',
        taskId: 'task-1',
      });
      const sent = spies.createEvents.mock.calls[0][0].events;

      expect(item.swapOccurrence).toMatchObject({
        dueDate: '2026-12-26',
        taskName: 'Water the plants',
      });
      expect(sent).toHaveLength(1);
      expect(sent[0].item.snapshot).toMatchObject({
        swapKind: 'SWAP',
        theirsName: 'Take out the trash',
        yoursName: 'Water the plants',
      });
    });

    it('SHOULD accept: tell the requester ACCEPTED and, for an open request, the other members TAKEN', async () => {
      const service = await prepare();
      const accepted = swapRequestFixture({
        resolvedAt: new Date('2026-12-23T13:00:00.000Z'),
        resolvedById: 'user-2',
        status: 'ACCEPTED' as never,
        targetUserId: null,
      });

      spies.accept.mockResolvedValue({
        item: accepted,
        memberIds: ['user-1', 'user-2', 'user-3'],
        overrides: [overrideFixture({ requestId: 'request-1', source: 'REQUEST' as never })],
      });
      spies.notificationUsers.mockResolvedValue([preferences('user-1'), preferences('user-3')]);

      const result = await service.acceptSwapRequest('user-2', 'request-1');
      const events = spies.createEvents.mock.calls[0][0].events;

      expect(result.item).toMatchObject({
        resolvedBy: { id: 'user-2', name: 'Pedro' },
        status: 'ACCEPTED',
      });
      expect(result.overrides[0]).toMatchObject({
        changedAt: '2026-12-23T12:00:00.000Z',
        source: 'REQUEST',
        taskId: 'task-1',
        userId: 'user-2',
      });
      expect(
        events.map((event: { item: { snapshot: { swapEvent: string }; userIds: string[] } }) => [
          event.item.userIds[0],
          event.item.snapshot.swapEvent,
        ]),
      ).toEqual([
        ['user-1', 'ACCEPTED'],
        ['user-3', 'TAKEN'],
      ]);
      expect(events[0].item.snapshot.actorName).toBe('Pedro');
    });

    it('SHOULD tell only the requester when a personal request is accepted', async () => {
      const service = await prepare();

      spies.accept.mockResolvedValue({
        item: swapRequestFixture({ resolvedById: 'user-2', status: 'ACCEPTED' as never }),
        memberIds: ['user-1', 'user-2', 'user-3'],
        overrides: [],
      });
      spies.notificationUsers.mockResolvedValue([preferences('user-1')]);

      await service.acceptSwapRequest('user-2', 'request-1');

      expect(spies.createEvents.mock.calls[0][0].events).toHaveLength(1);
    });

    it('SHOULD notify a refused personal request to the requester AND nobody for an open request that was only hidden', async () => {
      const service = await prepare();

      spies.refuse.mockResolvedValue({
        dismissedOnly: false,
        item: swapRequestFixture({ resolvedById: 'user-2', status: 'REFUSED' as never }),
        nobodyLeft: false,
      });
      spies.notificationUsers.mockResolvedValue([preferences('user-1')]);

      const refused = await service.refuseSwapRequest('user-2', 'request-1');

      expect(refused.item.status).toBe('REFUSED');
      expect(spies.createEvents.mock.calls[0][0].events[0].item.snapshot).toMatchObject({
        actorName: 'Pedro',
        swapEvent: 'REFUSED',
      });

      spies.createEvents.mockClear();
      spies.notificationUsers.mockClear();
      spies.refuse.mockResolvedValue({
        dismissedOnly: true,
        item: swapRequestFixture({ targetUserId: null }),
        nobodyLeft: true,
      });

      const dismissed = await service.refuseSwapRequest('user-2', 'request-1');

      expect(dismissed.item).toMatchObject({ nobodyLeft: true, status: 'OPEN' });
      expect(spies.notificationUsers).not.toHaveBeenCalled();
      expect(spies.createEvents).not.toHaveBeenCalled();
    });

    it('SHOULD cancel without a notice AND map the status of an expired open request as EXPIRED', async () => {
      const service = await prepare();

      spies.cancel.mockResolvedValue(
        swapRequestFixture({ resolvedById: 'user-1', status: 'CANCELLED' as never }),
      );

      expect((await service.cancelSwapRequest('user-1', 'request-1')).item.status).toBe(
        'CANCELLED',
      );
      expect(spies.createEvents).not.toHaveBeenCalled();

      spies.cancel.mockResolvedValue(
        swapRequestFixture({ expiresAt: new Date('2020-01-01T00:00:00.000Z') }),
      );

      expect((await service.cancelSwapRequest('user-1', 'request-1')).item.status).toBe('EXPIRED');
    });

    it('SHOULD tell the previous and the new owner of a direct change, never the author, and not twice', async () => {
      const service = await prepare();

      spies.setOwner.mockResolvedValue({
        changed: true,
        familyId: 'fam-1',
        override: overrideFixture({ userId: 'user-2' }),
        previousUserId: 'user-1',
        superseded: [],
      });
      spies.notificationUsers.mockResolvedValue([preferences('user-1'), preferences('user-2')]);

      const result = await service.setOwner('user-3', 'task-1', '2026-12-25', {
        reason: 'agreed',
        userId: 'user-2',
      });
      const events = spies.createEvents.mock.calls[0][0].events;

      expect(result.override).toMatchObject({ dueDate: '2026-12-25', userId: 'user-2' });
      expect(
        events.map((event: { item: { userIds: string[] } }) => event.item.userIds[0]).sort(),
      ).toEqual(['user-1', 'user-2']);
      expect(events[0].item).toMatchObject({
        route: '/routines/today?date=2026-12-25',
        snapshot: {
          actorName: 'Ana',
          ownerName: 'Pedro',
          swapEvent: 'CHANGED',
          taskName: 'Take out the trash',
        },
      });
      expect(events[0].item.sourceId).toMatch(/^task-1:\d+$/);

      spies.createEvents.mockClear();
      spies.setOwner.mockResolvedValue({
        changed: true,
        familyId: 'fam-1',
        override: null,
        previousUserId: 'user-2',
        superseded: [],
      });

      // The author is the previous owner: only the new owner hears about it.
      expect(
        (await service.setOwner('user-2', 'task-1', '2026-12-25', { userId: 'user-1' })).override,
      ).toBeNull();
      expect(spies.createEvents.mock.calls[0][0].events).toHaveLength(1);
    });

    it('SHOULD NOT notify when the owner did not change', async () => {
      const service = await prepare();

      spies.setOwner.mockResolvedValue({
        changed: false,
        familyId: 'fam-1',
        override: null,
        previousUserId: 'user-1',
        superseded: [],
      });

      await service.setOwner('user-3', 'task-1', '2026-12-25', { userId: 'user-1' });

      expect(spies.createEvents).not.toHaveBeenCalled();
    });

    it('SHOULD roll the write back when the notice fails (same transaction)', async () => {
      const service = await prepare();

      spies.createSwap.mockResolvedValue(swapRequestFixture());
      spies.notificationUsers.mockResolvedValue([preferences('user-2')]);
      spies.createEvents.mockRejectedValue(new Error('db'));

      await expect(
        service.createSwapRequest('user-1', {
          dueDate: '2026-12-25',
          kind: 'PASS' as never,
          taskId: 'task-1',
        }),
      ).rejects.toThrow('db');
      expect(spies.runInTransaction).toHaveBeenCalledTimes(1);
    });

    it('SHOULD list the requests with names only AND flag nobodyLeft on the outgoing open one', async () => {
      const service = await prepare();
      const incoming = swapRequestFixture({
        id: 'in',
        requesterId: 'user-2',
        targetUserId: 'user-1',
      });
      const outgoing = swapRequestFixture({ id: 'out', requesterId: 'user-1', targetUserId: null });

      spies.swapRequests.mockResolvedValue({
        incoming: [incoming],
        nobodyLeft: new Set(['out']),
        outgoing: [outgoing],
      });

      const result = await service.swapRequests('user-1', { familyId: 'fam-1' });

      expect(spies.swapRequests.mock.calls[0][0]).toMatchObject({
        familyId: 'fam-1',
        userId: 'user-1',
      });
      expect(result.incoming[0]).toMatchObject({
        id: 'in',
        nobodyLeft: false,
        requester: { name: 'Pedro' },
      });
      expect(result.outgoing[0]).toMatchObject({ id: 'out', nobodyLeft: true, target: null });
      expect(JSON.stringify(result)).not.toContain('@');
      expect(spies.users).toHaveBeenCalledTimes(1);
      expect(spies.refs).toHaveBeenCalledTimes(1);
    });

    it('SHOULD show a user who left as null AND an empty name for a missing record', async () => {
      const service = await prepare();

      spies.swapRequests.mockResolvedValue({
        incoming: [],
        nobodyLeft: new Set(),
        outgoing: [swapRequestFixture({ requesterId: null, targetUserId: 'user-9' })],
      });

      const result = await service.swapRequests('user-1', {});

      expect(result.outgoing[0].requester).toBeNull();
      expect(result.outgoing[0].target).toEqual({ id: 'user-9', name: '' });
    });

    it('SHOULD pass the options of a member with the viewer, the clock AND the members loader', async () => {
      const service = await prepare();
      const rows = [
        {
          dueDate: '2026-12-26',
          routineId: 'r',
          routineName: 'House',
          taskId: 't',
          taskName: 'Litter',
          time: { kind: 'ANY' },
          weight: 2,
        },
      ];

      spies.options.mockResolvedValue(rows);

      expect(await service.swapOptions('user-1', { familyId: 'fam-1', userId: 'user-2' })).toEqual({
        items: rows,
      });
      expect(spies.options.mock.calls[0][0]).toMatchObject({
        familyId: 'fam-1',
        targetUserId: 'user-2',
        userId: 'user-1',
      });
      expect(await spies.options.mock.calls[0][0].loadMemberIds('fam-1')).toEqual([
        'user-1',
        'user-2',
        'user-3',
      ]);
    });

    it('SHOULD map the turns of a task with the request as a full shape', async () => {
      const service = await prepare();

      spies.turns.mockResolvedValue({
        items: [
          {
            canRequest: false,
            dueDate: '2026-12-25',
            override: overrideFixture({ userId: 'user-2' }),
            ownerUserId: 'user-2',
            request: swapRequestFixture(),
          },
          {
            canRequest: true,
            dueDate: '2026-12-26',
            override: null,
            ownerUserId: 'user-1',
            request: null,
          },
        ],
        task: {
          familyId: 'fam-1',
          id: 'task-1',
          name: 'Trash',
          routineId: 'routine-1',
          routineName: 'House',
          time: { kind: 'ANY' },
          weight: 2,
        },
      });

      const turns = await service.taskTurns('user-1', 'task-1', { from: '2026-12-25' });

      expect(spies.turns.mock.calls[0][0]).toMatchObject({
        from: '2026-12-25',
        taskId: 'task-1',
        userId: 'user-1',
      });
      expect(turns.items[0].request).toMatchObject({
        id: 'request-1',
        occurrence: { taskName: 'Take out the trash' },
      });
      expect(turns.items[0].override?.userId).toBe('user-2');
      expect(turns.items[1]).toMatchObject({ canRequest: true, override: null, request: null });
      expect(turns.task.familyId).toBe('fam-1');
    });

    it('SHOULD map the new fields of the day: owner, override, request, canRequest, weight AND the incoming count', async () => {
      const service = await prepare();
      const task = dayTaskFixture({ assigneeIds: ['user-1'], id: 'task-1' });

      spies.day.mockResolvedValue({
        date: '2026-12-21',
        incomingRequests: 2,
        items: [
          {
            canRequest: true,
            dueDate: '2026-12-21',
            mark: null,
            nobodyLeft: undefined,
            override: overrideFixture({
              changedById: 'user-3',
              previousUserId: 'user-1',
              source: 'REQUEST' as never,
              userId: 'user-2',
            }),
            ownerUserId: 'user-2',
            request: swapRequestFixture({
              expiresAt: new Date('2099-01-01T00:00:00.000Z'),
              id: 'out',
              targetUserId: null,
            }),
            rotationNext: null,
            state: 'PENDING',
            task,
            turnUserId: 'user-2',
            week: null,
          },
          {
            canRequest: false,
            dueDate: '2026-12-21',
            mark: null,
            override: null,
            ownerUserId: null,
            request: swapRequestFixture({
              expiresAt: new Date('2099-01-01T00:00:00.000Z'),
              resolvedById: 'user-2',
              status: 'REFUSED' as never,
            }),
            rotationNext: null,
            state: 'PENDING',
            task,
            turnUserId: null,
            week: null,
          },
        ],
        nobodyLeft: new Set(['out']),
        previous: [],
        routines: new Map(),
        summary: { done: 0, due: 2, skipped: 0 },
        upcoming: [],
        weekGoals: [],
      });

      const day = await service.day('user-1', {});

      expect(spies.day.mock.calls[0][0]).toMatchObject({ userId: 'user-1' });
      expect(day.summary).toEqual({ done: 0, due: 2, incomingRequests: 2, skipped: 0 });
      expect(day.items[0]).toMatchObject({
        canRequest: true,
        override: {
          changedById: 'user-3',
          previousUserId: 'user-1',
          source: 'REQUEST',
          userId: 'user-2',
        },
        ownerUserId: 'user-2',
        request: { id: 'out', kind: 'PASS', nobodyLeft: true, status: 'OPEN', targetUserId: null },
        task: { weight: 2 },
      });
      expect(day.items[1].request).toMatchObject({ refusedById: 'user-2', status: 'REFUSED' });
    });
  });

  describe('overdue and missed (spec 179)', () => {
    const [viewer, other, gone] = ['user-1', 'user-2', 'user-9'];
    const taskId = '11111111-1111-4111-8111-111111111111';

    function entry(groupUserId: null | string, state = 'OVERDUE', ownerType = 'FAMILY') {
      const task = dayTaskFixture({ id: taskId, routineId: 'routine-1' });

      return {
        canRequest: false,
        dueDate: '2026-12-15',
        groupUserId,
        mark: null,
        missedBy: 'NEXT_OCCURRENCE',
        missedOn: '2026-12-22',
        override: null,
        ownerUserId: groupUserId,
        request: null,
        rotationNext: null,
        state,
        task: { ...task, routine: { ...task.routine, ownerType } },
        turnUserId: null,
        week: null,
      };
    }
    function overdueResult(overrides = {}) {
      const task = dayTaskFixture({ id: taskId });

      return {
        alerts: [
          {
            count: 7,
            dueDates: ['7', '6', '5', '4', '3', '2', '1'].map((day) => `2026-12-1${day}`),
            routineId: 'routine-1',
            taskId,
            taskName: 'Trash',
            userId: other,
          },
        ],
        counts: { byUser: {}, mine: 1, missed: 1, total: 3, unassigned: 0 },
        markWindowStart: '2026-12-16',
        missed: [entry(other, 'MISSED')],
        overdue: [entry(viewer), entry(other), entry(gone)],
        routines: new Map([[task.routine.id, { ...task.routine, readOnly: false }]]),
        today: '2026-12-23',
        ...overrides,
      };
    }

    it('SHOULD resolve names with ONE users call, order people AND never return an e-mail', async () => {
      const service = await setup();

      spies.members.mockResolvedValue([
        { email: 'one@example.com', status: 'JOINED', userId: viewer },
        { email: 'two@example.com', status: 'JOINED', userId: other },
      ]);
      spies.users.mockResolvedValue([
        { email: 'one@example.com', id: viewer, name: 'Zed' },
        { email: 'two@example.com', id: other, name: 'Amy' },
      ]);
      spies.overdue.mockResolvedValue(overdueResult());

      const result = await service.overdue(viewer, {});

      expect(spies.users).toHaveBeenCalledTimes(1);
      expect(result.people).toEqual([
        { kind: 'VIEWER', name: 'Zed', userId: viewer },
        { kind: 'MEMBER', name: 'Amy', userId: other },
      ]);
      expect(JSON.stringify(result)).not.toContain('@');
      expect(result.timeZone).toBe('Asia/Tokyo');
      expect(result.overdue.map((item) => item.ownerUserId)).toEqual([viewer, other, null]);
      expect(result.counts).toEqual({
        byUser: { [other]: 1, [viewer]: 1 },
        mine: 1,
        missed: 1,
        total: 3,
        unassigned: 1,
      });
      expect(result.missed[0]).toMatchObject({ missedBy: 'NEXT_OCCURRENCE', state: 'MISSED' });
      expect(Object.keys(result.routines)).toEqual(['routine-1']);
    });

    it('SHOULD cap the alert dates at 5 but keep the real count AND add the task name', async () => {
      const service = await setup();

      spies.members.mockResolvedValue([{ status: 'JOINED', userId: other }]);
      spies.users.mockResolvedValue([{ id: other, name: 'Amy' }]);
      spies.overdue.mockResolvedValue(overdueResult());

      const result = await service.overdue(viewer, {});

      expect(result.alerts[0]).toMatchObject({ count: 7, taskName: 'Trash', userId: other });
      expect(result.alerts[0].dueDates).toHaveLength(5);
    });

    it('SHOULD load member ids only for the selected family AND pass the query through', async () => {
      const service = await setup();

      spies.members.mockResolvedValue([{ status: 'JOINED', userId: viewer }]);
      spies.users.mockResolvedValue([{ id: viewer, name: 'Zed' }]);
      spies.overdue.mockResolvedValue(overdueResult({ alerts: [], missed: [], overdue: [] }));

      await service.overdue(viewer, { ownerId: viewer });
      expect(spies.members).not.toHaveBeenCalled();

      await service.overdue(viewer, { ownerId: 'fam-1' });

      expect(spies.members).toHaveBeenCalledTimes(1);
      expect(spies.overdue.mock.calls[1][0].memberIdsByFamily.get('fam-1')).toEqual([viewer]);
    });

    it('SHOULD skip a batch with the clock AND map one occurrence per date (spec 179)', async () => {
      const service = await setup();
      const task = dayTaskFixture({ id: taskId });

      spies.skipBatch.mockResolvedValue([
        {
          ...entry(viewer),
          mark: markFixture({ dueDate: '2026-12-15', status: 'SKIPPED' as never }),
          missedOn: null,
          state: 'SKIPPED',
          task,
        },
      ]);

      const result = await service.skipBatch(viewer, taskId, {
        dueDates: ['2026-12-15'],
        reason: null,
        reasonKey: 'NO_TIME' as never,
      });
      const input = spies.skipBatch.mock.calls[0][0];

      expect(input.accessibleOwners).toEqual(owners);
      expect(input).toMatchObject({
        dueDates: ['2026-12-15'],
        skipReason: undefined,
        skipReasonKey: 'NO_TIME',
        taskId,
        userId: viewer,
      });
      expect(Object.keys(input.clock).sort()).toEqual(['minutes', 'today']);
      expect(result.items[0]).toMatchObject({ missedOn: null, state: 'SKIPPED' });
    });

    it('SHOULD map an override, an entry without a group AND the family name of each routine', async () => {
      const service = await setup();
      const task = dayTaskFixture({ id: taskId });
      function routine(id: string, ownerId: string, ownerType: string) {
        return [id, { ...task.routine, id, ownerId, ownerType, readOnly: true }] as const;
      }

      spies.members.mockResolvedValue([{ status: 'JOINED', userId: viewer }]);
      spies.users.mockResolvedValue([{ id: viewer, name: 'Zed' }]);
      spies.overdue.mockResolvedValue(
        overdueResult({
          alerts: [],
          missed: [],
          overdue: [
            {
              ...entry(null),
              override: {
                changedById: other,
                previousUserId: viewer,
                reason: 'x',
                source: 'DIRECT',
                userId: other,
              },
            },
          ],
          routines: new Map([
            routine('r-fam', 'fam-1', 'FAMILY'),
            routine('r-gone', 'fam-gone', 'FAMILY'),
            routine('r-own', viewer, 'USER'),
          ]),
        }),
      );

      const result = await service.overdue(viewer, {});

      expect(result.overdue[0]).toMatchObject({
        override: { changedById: other, previousUserId: viewer, source: 'DIRECT', userId: other },
        ownerUserId: null,
      });
      expect(result.counts.unassigned).toBe(1);
      expect(result.routines['r-fam'].owner).toEqual({
        id: 'fam-1',
        name: 'Family One',
        type: 'FAMILY',
      });
      expect(result.routines['r-gone'].owner.name).toBe('');
      expect(result.routines['r-own']).toMatchObject({
        owner: { name: '', type: 'USER' },
        readOnly: true,
      });
    });

    it('SHOULD pass a free-text reason of the batch skip through', async () => {
      const service = await setup();

      spies.skipBatch.mockResolvedValue([]);

      await service.skipBatch(viewer, taskId, { dueDates: ['2026-12-15'], reason: 'Sick' });

      expect(spies.skipBatch.mock.calls[0][0]).toMatchObject({
        skipReason: 'Sick',
        skipReasonKey: undefined,
      });
    });

    it('SHOULD let the 403 of the use case through', async () => {
      const service = await setup();

      spies.overdue.mockRejectedValue(new Error('403'));

      await expect(service.overdue(viewer, { ownerId: 'fam-9' })).rejects.toThrow('403');
    });

    it('SHOULD add missedOn, previousTotal, myOverdue, the alerts AND the week missed count', async () => {
      const service = await setup();
      const task = dayTaskFixture({ id: taskId });

      spies.day.mockResolvedValue({
        date: '2026-12-21',
        incomingRequests: 0,
        items: [{ ...entry(viewer), missedOn: '2026-12-22', state: 'PENDING', task }],
        nobodyLeft: new Set(),
        previous: [],
        previousTotal: 7,
        routines: new Map(),
        summary: { done: 0, due: 1, myOverdue: 3, skipped: 0 },
        upcoming: [],
        weekGoals: [],
      });

      const day = await service.day(viewer, {});

      expect(day.previousTotal).toBe(7);
      expect(day.summary.myOverdue).toBe(3);
      expect(day.items[0].missedOn).toBe('2026-12-22');

      spies.members.mockResolvedValue([]);
      spies.users.mockResolvedValue([{ id: viewer, name: 'Zed' }]);
      spies.week.mockResolvedValue({
        alerts: overdueResult().alerts,
        days: [],
        goals: [{ done: 1, missed: 2, rowUserId: null, target: 3, task }],
        items: [],
        people: [{ kind: RoutineWeekPersonKind.VIEWER, userId: viewer }],
        routines: new Map(),
        showUnassigned: false,
        today: '2026-12-23',
        week: '2026-12-14',
      });

      const week = await service.week(viewer, { week: '2026-12-14' });

      expect(week.weekGoals[0].missed).toBe(2);
      expect(week.alerts[0]).toMatchObject({ count: 7, taskName: 'Trash' });
      expect(week.alerts[0].dueDates).toHaveLength(5);
    });
  });
});

describe('RoutineService notices (spec 180)', () => {
  const upcoming = [
    {
      dueDate: '2026-12-24',
      skipped: null,
      takenById: null,
      taskId: 'task-1',
      taskName: 'Regar as plantas',
      time: '19:00',
      whose: 'ANY_MEMBER',
    },
    {
      dueDate: '2026-12-25',
      skipped: 'SWAPPED_AWAY',
      takenById: 'user-2',
      taskId: 'task-2',
      taskName: 'Tirar o lixo',
      time: '20:00',
      whose: 'MINE',
    },
    {
      dueDate: '2026-12-26',
      skipped: 'QUIET_HOURS',
      takenById: null,
      taskId: 'task-3',
      taskName: 'Varrer o quintal',
      time: '06:30',
      whose: 'MINE',
    },
  ];
  const prefs = {
    disabledFamilyIds: ['fam-off'],
    preferences: {
      disabledTypes: ['ROUTINE_ALERT'],
      locale: 'pt-BR',
      quietEndMinute: 420,
      quietStartMinute: 1320,
      summaryMinute: 480,
      timeZone: 'America/Sao_Paulo',
    },
  };

  async function ready() {
    const service = await setup();

    spies.preferences.mockResolvedValue(prefs);
    spies.notices.mockResolvedValue({
      muted: false,
      routine: routineFixture({
        id: 'routine-1',
        name: 'Casa',
        owner: 'FAMILY' as never,
        ownerId: 'fam-1',
      }),
      upcoming,
    });
    spies.users.mockResolvedValue([{ email: 'marina@x.com', id: 'user-2', name: 'Marina' }]);

    return service;
  }

  it('SHOULD answer the contract shape: types in group order, quiet, taker name and no e-mail', async () => {
    const service = await ready();
    const payload = await service.notices('user-1', 'routine-1');

    expect(payload).toMatchObject({
      muted: false,
      quiet: { end: '07:00', start: '22:00' },
      routine: { id: 'routine-1', name: 'Casa', ownerName: 'Family One', ownerType: 'FAMILY' },
      timeZone: 'America/Sao_Paulo',
    });
    expect(payload.types).toEqual([
      { enabled: true, type: 'ROUTINE_SWAP' },
      { enabled: true, type: 'ROUTINE_REMINDER' },
      { enabled: true, type: 'ROUTINE_DAY' },
      { enabled: false, type: 'ROUTINE_ALERT' },
    ]);
    expect(payload.upcoming[1]).toEqual({
      dueDate: '2026-12-25',
      skipped: 'SWAPPED_AWAY',
      takenBy: { id: 'user-2', name: 'Marina' },
      taskId: 'task-2',
      taskName: 'Tirar o lixo',
      time: '20:00',
      whose: 'MINE',
    });
    expect(payload.upcoming[0].takenBy).toBeNull();
    expect(JSON.stringify(payload)).not.toContain('@');
    expect(spies.notices).toHaveBeenCalledWith(
      expect.objectContaining({
        disabledFamilyIds: ['fam-off'],
        quiet: { endMinute: 420, startMinute: 1320 },
        reminderEnabled: true,
        routineId: 'routine-1',
        userId: 'user-1',
      }),
    );
    expect(spies.users).toHaveBeenCalledWith({ ids: ['user-2'] });
  });

  it('SHOULD answer quiet null when the start equals the end and reminderEnabled false when the type is off', async () => {
    const service = await ready();

    spies.preferences.mockResolvedValue({
      ...prefs,
      preferences: {
        ...prefs.preferences,
        disabledTypes: ['ROUTINE_REMINDER'],
        quietEndMinute: 0,
        quietStartMinute: 0,
      },
    });
    spies.notices.mockResolvedValue({
      muted: true,
      routine: routineFixture({ id: 'routine-1' }),
      upcoming: [],
    });

    const payload = await service.notices('user-1', 'routine-1');

    expect(payload).toMatchObject({
      muted: true,
      quiet: null,
      routine: { ownerName: '' },
      upcoming: [],
    });
    expect(payload.types[1]).toEqual({ enabled: false, type: 'ROUTINE_REMINDER' });
    expect(spies.notices).toHaveBeenCalledWith(expect.objectContaining({ reminderEnabled: false }));
    expect(spies.users).not.toHaveBeenCalled();
  });

  it('SHOULD pass a 403/404 of the use case through', async () => {
    const service = await ready();

    spies.notices.mockRejectedValue(new Error('not found'));

    await expect(service.notices('user-1', 'routine-x')).rejects.toThrow('not found');
  });

  it('SHOULD write the mute with the readable owners and answer the new state like the GET', async () => {
    const service = await ready();

    spies.setMute.mockResolvedValue({ muted: true });
    spies.notices.mockResolvedValue({
      muted: true,
      routine: routineFixture({ id: 'routine-1' }),
      upcoming: [],
    });

    const payload = await service.setNotices('user-1', 'routine-1', { muted: true });

    expect(spies.setMute).toHaveBeenCalledWith({
      accessibleOwners: owners,
      muted: true,
      routineId: 'routine-1',
      userId: 'user-1',
    });
    expect(payload.muted).toBe(true);
    expect(spies.families).toHaveBeenCalledTimes(1);
  });

  it('SHOULD title the rows of today in the language of the user and drop the families turned off', async () => {
    const service = await ready();

    spies.families.mockResolvedValue([
      { archived: false, familyId: 'fam-1', name: 'Family One' },
      { archived: false, familyId: 'fam-off', name: 'Off' },
    ]);
    spies.noticesToday.mockResolvedValue([
      {
        count: 3,
        kind: 'REMINDER',
        minute: 1140,
        names: ['A', 'B', 'C'],
        type: 'ROUTINE_REMINDER',
      },
      { count: 1, kind: 'LATE', minute: 1260, names: ['Tirar o lixo'], type: 'ROUTINE_ALERT' },
      {
        count: 1,
        kind: 'SUMMARY',
        minute: 480,
        names: [],
        summary: { overdue: 1, timed: 3, today: 5 },
        type: 'ROUTINE_DAY',
      },
    ]);

    const result = await service.noticesToday('user-1');

    expect(result.items).toEqual([
      {
        count: 3,
        kind: 'REMINDER',
        time: '19:00',
        title: '3 tarefas agora',
        type: 'ROUTINE_REMINDER',
      },
      {
        count: 1,
        kind: 'LATE',
        time: '21:00',
        title: 'Tirar o lixo está atrasada',
        type: 'ROUTINE_ALERT',
      },
      {
        count: 1,
        kind: 'SUMMARY',
        time: '08:00',
        title: 'Resumo: 5 tarefas suas hoje, 1 atrasada',
        type: 'ROUTINE_DAY',
      },
    ]);
    expect(spies.noticesToday).toHaveBeenCalledWith(
      expect.objectContaining({
        accessibleOwners: [
          { owner: 'USER', ownerId: 'user-1' },
          { archived: false, owner: 'FAMILY', ownerId: 'fam-1' },
        ],
        summaryMinute: 480,
        timeZone: 'America/Sao_Paulo',
        userId: 'user-1',
      }),
    );
  });

  it('SHOULD title the rows in English', async () => {
    const service = await ready();

    spies.preferences.mockResolvedValue({
      ...prefs,
      preferences: { ...prefs.preferences, locale: 'en-US' },
    });
    spies.noticesToday.mockResolvedValue([
      { count: 2, kind: 'LATE', minute: 1260, names: [], type: 'ROUTINE_ALERT' },
    ]);

    expect((await service.noticesToday('user-1')).items[0].title).toBe('2 tasks overdue');
  });

  describe('home (spec 181)', () => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const routineId = '22222222-2222-4222-8222-222222222222';

    function occurrence(
      overrides: Record<string, unknown> = {},
      task: Record<string, unknown> = {},
    ) {
      const base = dayTaskFixture({
        id: taskId,
        name: 'Feed Mel',
        routineId,
        time: { kind: RoutineTimeKind.EXACT, time: '19:00' },
        ...task,
      });

      return {
        dueDate: '2026-12-24',
        mark: null,
        ownerUserId: 'user-1',
        state: 'PENDING',
        task: {
          ...base,
          routine: { ...base.routine, color: '#C2410C', icon: 'dog', name: 'Mel care' },
        },
        week: null,
        ...overrides,
      };
    }
    function data(overrides: Record<string, unknown> = {}) {
      return {
        hasRoutines: true,
        pending: [occurrence()],
        pendingTotal: 5,
        summary: {
          done: 4,
          due: 9,
          incomingRequests: 1,
          myOverdue: 2,
          skipped: 0,
          tomorrowDue: 6,
        },
        today: '2026-12-24',
        weekGoals: [occurrence({ week: { done: 2, target: 3 } }, { name: 'Gym' })],
        weekGoalsTotal: 1,
        ...overrides,
      };
    }

    it('SHOULD map the use case data to the exact contract', async () => {
      const service = await setup();

      spies.home.mockResolvedValue(data());

      const result = await service.home('user-1', {});

      expect(result).toEqual({
        hasRoutines: true,
        pending: [
          {
            anyMember: false,
            dayPeriod: null,
            dueDate: '2026-12-24',
            expensePlan: null,
            name: 'Feed Mel',
            ownerUserId: 'user-1',
            roomId: null,
            routineId,
            state: 'PENDING',
            stockItems: [],
            stockMode: 'AUTO',
            taskId,
            timeKind: 'EXACT',
            timeOfDay: '19:00',
          },
        ],
        pendingTotal: 5,
        rooms: [],
        routines: { [routineId]: { color: '#C2410C', icon: 'dog', name: 'Mel care' } },
        summary: {
          done: 4,
          due: 9,
          incomingRequests: 1,
          myOverdue: 2,
          skipped: 0,
          tomorrowDue: 6,
        },
        timeZone: 'Asia/Tokyo',
        today: '2026-12-24',
        weekGoals: [{ done: 2, name: 'Gym', routineId, target: 3, taskId }],
        weekGoalsTotal: 1,
      });
      expect(Object.keys(result)).not.toContain('email');
    });

    it('SHOULD pass the readable owners, the user clock AND the owner ids to the use case', async () => {
      const service = await setup();

      spies.home.mockResolvedValue(data({ pending: [], weekGoals: [] }));
      await service.home('user-1', { ownerIds: ['fam-1'] });

      expect(spies.home).toHaveBeenCalledWith(
        expect.objectContaining({
          accessibleOwners: owners,
          clock: expect.objectContaining({
            minutes: expect.any(Number),
            today: expect.any(String),
          }),
          ownerIds: ['fam-1'],
          userId: 'user-1',
        }),
      );
    });

    it('SHOULD flag anyMember only for a family task without owner, AND give the period of a PERIOD task', async () => {
      const service = await setup();
      const family = occurrence(
        { ownerUserId: null, state: 'OVERDUE' },
        { time: { kind: RoutineTimeKind.PERIOD, period: RoutineDayPeriod.EVENING } },
      );

      family.task.routine.ownerType = 'FAMILY' as never;
      spies.home.mockResolvedValue(data({ pending: [family], weekGoals: [] }));

      const result = await service.home('user-1', {});

      expect(result.pending[0]).toMatchObject({
        anyMember: true,
        dayPeriod: 'EVENING',
        state: 'OVERDUE',
        timeKind: 'PERIOD',
        timeOfDay: null,
      });
      expect(result.routines).toEqual({ [routineId]: expect.any(Object) });
    });

    it('SHOULD hold no routine ref when there is no row', async () => {
      const service = await setup();

      spies.home.mockResolvedValue(data({ hasRoutines: false, pending: [], weekGoals: [] }));

      expect((await service.home('user-1', {})).routines).toEqual({});
    });

    it('SHOULD answer a week goal without progress as zero of zero', async () => {
      const service = await setup();

      spies.home.mockResolvedValue(data({ pending: [], weekGoals: [occurrence({ week: null })] }));

      const result = await service.home('user-1', {});

      expect(result.weekGoals[0]).toEqual(expect.objectContaining({ done: 0, target: 0 }));
    });
  });

  describe('task history (spec 182)', () => {
    const taskId = '33333333-3333-4333-8333-333333333333';
    const routineId = '22222222-2222-4222-8222-222222222222';
    const viewer = 'user-1';

    function data(overrides: Record<string, unknown> = {}) {
      const period = {
        cutByCountFrom: false,
        done: 4,
        from: '2026-11-25',
        key: '30D',
        missed: 1,
        rate: 80,
        skipped: 0,
        to: '2026-12-24',
        unit: 'OCCURRENCE',
      };

      return {
        countFrom: '2026-12-10',
        days: [
          {
            actions: ['UNDO'],
            date: '2026-12-23',
            kind: 'DUE',
            mark: {
              doneById: 'user-2',
              doneOn: '2026-12-23',
              markedAt: new Date('2026-12-23T22:00:00.000Z'),
              markedById: viewer,
              skipReason: null,
              skipReasonKey: null,
              status: 'DONE',
              turnUserId: 'user-3',
            },
            ownerUserId: 'user-3',
            state: 'DONE',
          },
        ],
        month: '2026-12',
        period: '30D',
        range: { firstMonth: '2026-11', lastMonth: '2026-12' },
        readOnly: false,
        routine: routineFixture({ id: routineId, owner: 'FAMILY' as never, ownerId: 'fam-1' }),
        stats: {
          closedInLookback: 5,
          coveredCount: 1,
          doers: [
            { count: 1, userId: 'user-2' },
            { count: 1, userId: null },
            { count: 3, userId: 'user-9' },
            { count: 1, userId: viewer },
          ],
          period,
          record: { capped: false, from: '2026-12-11', length: 4, to: '2026-12-23' },
          streak: { brokenOn: null, capped: false, current: 4, since: '2026-12-11' },
        },
        task: taskFixture({ id: taskId, scheduleChangedOn: '2026-12-10' }),
        today: '2026-12-24',
        userIds: ['user-2', 'user-3', 'user-9'],
        window: { archivedOn: null },
        ...overrides,
      };
    }

    it('SHOULD map the contract: people with names only, doers named, former members flagged', async () => {
      const service = await setup();

      spies.taskHistory.mockResolvedValue(data());
      spies.users.mockResolvedValue([
        { email: 'a@example.com', id: viewer, name: 'Alex' },
        { email: 'b@example.com', id: 'user-2', name: 'Bia' },
        { email: 'c@example.com', id: 'user-3', name: 'Caio' },
      ]);

      const result = await service.taskHistory(viewer, taskId, { period: '30D' as never });

      expect(result.people).toEqual({
        'user-1': { kind: 'VIEWER', name: 'Alex' },
        'user-2': { kind: 'MEMBER', name: 'Bia' },
        'user-3': { kind: 'MEMBER', name: 'Caio' },
      });
      expect(JSON.stringify(result)).not.toContain('@example.com');
      expect(result.stats?.doers).toEqual([
        { count: 3, former: true, name: '', userId: 'user-9' },
        { count: 1, former: true, name: '', userId: null },
        { count: 1, former: false, name: 'Alex', userId: viewer },
        { count: 1, former: false, name: 'Bia', userId: 'user-2' },
      ]);
      expect(result.days[0].mark?.markedAt).toBe('2026-12-23T22:00:00.000Z');
      expect(result).toMatchObject({
        countFrom: '2026-12-10',
        month: '2026-12',
        routine: { owner: { id: 'fam-1', name: 'Family One', type: 'FAMILY' }, readOnly: false },
        task: { archivedOn: null, scheduleChangedOn: '2026-12-10' },
        timeZone: 'Asia/Tokyo',
        today: expect.any(String),
      });
      expect(result.stats?.period.key).toBe('30D');
    });

    it('SHOULD pass the owners, the clock AND the time zone, and resolve the names in ONE read', async () => {
      const service = await setup();

      spies.taskHistory.mockResolvedValue(data({ stats: null }));
      spies.users.mockResolvedValue([]);
      await service.taskHistory(viewer, taskId, { month: '2026-11' });

      expect(spies.taskHistory).toHaveBeenCalledWith(
        expect.objectContaining({
          accessibleOwners: owners,
          month: '2026-11',
          taskId,
          timeZone: 'Asia/Tokyo',
          userId: viewer,
        }),
      );
      expect(spies.users).toHaveBeenCalledTimes(1);
      expect(spies.users).toHaveBeenCalledWith({ ids: expect.arrayContaining([viewer, 'user-2']) });
    });

    it('SHOULD give a personal routine an empty owner name AND let the errors through', async () => {
      const service = await setup();

      spies.taskHistory.mockResolvedValue(
        data({ routine: routineFixture({ id: routineId }), stats: null }),
      );
      spies.users.mockResolvedValue([]);

      expect((await service.taskHistory(viewer, taskId, {})).routine.owner.name).toBe('');

      spies.taskHistory.mockRejectedValue(new Error('MONTH_OUT_OF_RANGE'));
      await expect(service.taskHistory(viewer, taskId, {})).rejects.toThrow('MONTH_OUT_OF_RANGE');
    });
  });

  describe('report (spec 183)', () => {
    const viewer = 'user-1';

    function card(overrides = {}) {
      return {
        coveredByOthers: 0,
        coveredOthers: 3,
        done: 38,
        kind: 'VIEWER',
        load: 70,
        missed: 2,
        name: 'Alex',
        ownDone: 41,
        rate: 95,
        skipped: 4,
        userId: viewer,
        ...overrides,
      };
    }
    function reportData(overrides = {}) {
      const counts = { done: 93, missed: 17, rate: 85, skipped: 8 };

      return {
        fairShare: 53,
        hasRoutines: true,
        highlights: { alerts: [], mostMissed: [], streaks: [] },
        overview: { ...counts, previous: { ...counts, rate: 83 }, rateDelta: 2 },
        owners: [
          { owner: 'USER', ownerId: viewer },
          { owner: 'FAMILY', ownerId: 'fam-1' },
        ],
        people: [
          card(),
          card({ formerKey: 'fm-abc', kind: 'FORMER_MEMBER', name: null, userId: null }),
        ],
        period: {
          countUntil: '2026-12-24',
          current: true,
          end: '2026-12-31',
          kind: 'MONTH',
          previous: { end: '2026-11-30', start: '2026-11-01' },
          range: { first: '2025-12-01', last: '2026-12-01' },
          start: '2026-12-01',
        },
        routines: [],
        series: [],
        today: '2026-12-24',
        unowned: { hasTasks: true, missed: 3, skipped: 1 },
        ...overrides,
      };
    }

    it('SHOULD answer the contract with the owner names, the zone AND no e-mail', async () => {
      const service = await setup();

      spies.members.mockResolvedValue([
        { email: 'one@example.com', status: 'JOINED', userId: viewer },
      ]);
      spies.users.mockResolvedValue([{ email: 'one@example.com', id: viewer, name: 'Alex' }]);
      spies.report.mockResolvedValue(reportData());

      const result = await service.report(viewer, { period: ReportKind.MONTH });

      expect(result.owners).toEqual([
        { id: viewer, name: null, type: 'USER' },
        { id: 'fam-1', name: 'Family One', type: 'FAMILY' },
      ]);
      expect(result.previous).toEqual({ end: '2026-11-30', start: '2026-11-01' });
      expect(result.period.range).toEqual({ first: '2025-12-01', last: '2026-12-01' });
      expect(result.timeZone).toBe('Asia/Tokyo');
      expect(result.people[1]).toMatchObject({ formerKey: 'fm-abc', name: null, userId: null });
      expect(JSON.stringify(result)).not.toContain('@');
      expect(spies.users).toHaveBeenCalledTimes(1);
    });

    it('SHOULD pass the defaults AND skip the family members for a personal scope', async () => {
      const service = await setup();

      spies.users.mockResolvedValue([{ id: viewer, name: 'Alex' }]);
      spies.report.mockResolvedValue(reportData({ fairShare: null, unowned: null }));

      const result = await service.report(viewer, { ownerId: 'PERSONAL' });

      expect(spies.members).not.toHaveBeenCalled();
      expect(spies.report).toHaveBeenCalledWith(
        expect.objectContaining({
          kind: 'WEEK',
          ownerId: 'PERSONAL',
          start: undefined,
          userId: viewer,
        }),
      );
      expect(result.fairShare).toBeNull();
      expect(result.unowned).toBeNull();
    });

    it('SHOULD let a 404 AND a 422 through', async () => {
      const service = await setup();

      spies.users.mockResolvedValue([]);
      await expect(
        service.report(viewer, { ownerId: '9d1e1c52-9a1f-4e3c-8a3b-1d3f3b0f9f11' }),
      ).rejects.toThrow();
      spies.report.mockRejectedValue(new Error('PERIOD_START_INVALID'));
      await expect(service.report(viewer, {})).rejects.toThrow('PERIOD_START_INVALID');
    });

    it('SHOULD keep the payload of a family with 100 routines under 32 KB', async () => {
      const service = await setup();
      const routines = Array.from({ length: 100 }, (_, index) => ({
        archived: false,
        color: '#0E6B4F',
        done: 44,
        icon: 'home',
        id: `7d1e0000-0000-4000-8000-${String(index).padStart(12, '0')}`,
        missed: 11,
        name: `Routine number ${index}`,
        owner: { id: 'fam-1', type: 'FAMILY' },
        rate: 80,
        skipped: 3,
      }));
      const people = Array.from({ length: 12 }, (_, index) =>
        card({ name: `Member ${index}`, userId: `user-${index}` }),
      );

      spies.users.mockResolvedValue([{ id: viewer, name: 'Alex' }]);
      spies.report.mockResolvedValue(
        reportData({
          people,
          routines,
          series: Array.from({ length: 31 }, () => ({
            done: 5,
            from: '2026-12-01',
            future: false,
            missed: 1,
            to: '2026-12-01',
          })),
        }),
      );

      const result = await service.report(viewer, {});

      expect(JSON.stringify(result).length).toBeLessThan(32768);
    });

    it('SHOULD answer the person report with the people map AND the former card', async () => {
      const service = await setup();

      spies.members.mockResolvedValue([]);
      spies.users.mockResolvedValue([{ id: viewer, name: 'Alex' }]);
      spies.personReport.mockResolvedValue({
        counts: { all: 1, covered: 0, missed: 1, skipped: 0 },
        items: [],
        people: new Map([[viewer, { kind: 'VIEWER', name: 'Alex' }]]),
        period: reportData().period,
        person: { ...card(), fairShare: null },
        today: '2026-12-24',
        truncated: false,
      });

      const result = await service.personReport(viewer, viewer, { filter: ReportFilter.MISSED });

      expect(spies.personReport).toHaveBeenCalledWith(
        expect.objectContaining({ filter: 'MISSED', userKey: viewer }),
      );
      expect(result.people).toEqual({ [viewer]: { kind: 'VIEWER', name: 'Alex' } });
      expect(result.period).not.toHaveProperty('range');
      expect(result.timeZone).toBe('Asia/Tokyo');
    });
  });

  describe('rooms and maintenance (spec 185)', () => {
    const roomA = {
      color: '#2E7D32',
      icon: 'home',
      id: 'a1a1a1a1-1111-4111-8111-111111111111',
      name: 'Kitchen',
      position: 1,
    };
    const roomB = {
      color: '#C2410C',
      icon: 'sofa',
      id: 'b2b2b2b2-2222-4222-8222-222222222222',
      name: 'Living',
      position: 0,
    };

    it('SHOULD map the room, the mode, the last done AND the computed maintenance on a task', async () => {
      const service = await setup();

      spies.updateTask.mockResolvedValue(
        taskFixture({
          frequency: { interval: 3, kind: 'INTERVAL', unit: 'MONTH' } as never,
          lastDoneBefore: '2026-08-12',
          maintenance: null,
          roomId: roomA.id,
          scheduleMode: 'CALENDAR' as never,
        }),
      );

      const { item } = await service.updateTask('user-1', 'task-1', { roomId: roomA.id });

      expect(item).toMatchObject({
        lastDoneBefore: '2026-08-12',
        maintenance: { automatic: true, value: true },
        nextDueDate: null,
        roomId: roomA.id,
        scheduleMode: 'CALENDAR',
      });
    });

    it('SHOULD answer the open date of a task counting from the last time done AND the stored choice', async () => {
      const service = await setup();
      const floating = {
        anchor: '2026-08-12',
        closedSinceRotation: 0,
        markDates: new Set<string>(),
      };

      spies.createTask.mockResolvedValue(
        taskFixture({
          floating,
          frequency: { interval: 3, kind: 'INTERVAL', unit: 'MONTH' } as never,
          lastDoneBefore: '2026-08-12',
          maintenance: false,
          scheduleMode: 'FROM_LAST_DONE' as never,
          startDate: '2026-08-12',
        }),
      );

      const { item } = await service.createTask('user-1', 'routine-1', { name: 'Filter' });

      expect(item).toMatchObject({
        maintenance: { automatic: false, value: false },
        nextDueDate: '2026-11-12',
        scheduleMode: 'FROM_LAST_DONE',
      });
    });

    it('SHOULD list the rooms in use of the day (by position), the room id AND the maintenance flag per item', async () => {
      const service = await setup();
      const kitchen = dayTaskFixture({ id: 'task-1', room: roomA });
      const living = dayTaskFixture({ id: 'task-2', room: roomB });
      const none = dayTaskFixture({ id: 'task-3' });
      function occurrence(task: typeof kitchen) {
        return {
          dueDate: '2026-12-21',
          mark: markFixture({ note: 'New filter', taskId: task.id }),
          state: 'DONE',
          task,
          week: null,
        };
      }

      spies.day.mockResolvedValue({
        date: '2026-12-21',
        items: [occurrence(kitchen), occurrence(living), occurrence(none), occurrence(kitchen)],
        previous: [],
        previousTotal: 0,
        routines: new Map(),
        summary: { done: 3, due: 3, maintenanceOverdue: 2, myOverdue: 0, skipped: 0 },
        upcoming: [],
        weekGoals: [],
      });

      const day = await service.day('user-1', {});

      expect(day.rooms).toEqual([roomB, roomA]);
      expect(day.items.map((item) => item.roomId)).toEqual([roomA.id, roomB.id, null, roomA.id]);
      expect(day.items[0]).toMatchObject({ mark: { note: 'New filter' } });
      expect(day.items[0].maintenance).toBe(false);
      expect(day.summary).toMatchObject({ maintenanceOverdue: 2 });
    });

    it('SHOULD add the next open date to a mark of a floating task AND leave it out otherwise', async () => {
      const service = await setup();
      const base = {
        dueDate: '2026-12-21',
        mark: markFixture(),
        state: 'DONE',
        stock: noStock,
        task: dayTaskFixture(),
        week: null,
      };

      spies.setMark.mockResolvedValueOnce({ ...base, nextDueDate: '2027-03-24' });
      spies.setMark.mockResolvedValueOnce(base);

      await expect(
        service.setMark('user-1', 'task-1', '2026-12-21', { doneOn: '2026-12-21', note: 'ok' }),
      ).resolves.toMatchObject({ nextDueDate: '2027-03-24' });
      expect(spies.setMark.mock.calls[0][0]).toMatchObject({ doneOn: '2026-12-21', note: 'ok' });
      expect(
        await service.setMark('user-1', 'task-1', '2026-12-21', { status: 'DONE' }),
      ).not.toHaveProperty('nextDueDate');
    });

    it('SHOULD answer roomsCleared only on an owner move AND pass the locale through', async () => {
      const service = await setup();

      spies.updateRoutine.mockResolvedValue({ ...summary(), roomsCleared: 3 });

      const moved = await service.update('user-1', 'r-1', {
        locale: 'pt-BR',
        ownerId: 'fam-9',
        ownerType: 'FAMILY',
      });
      const renamed = await service.update('user-1', 'r-1', { name: 'House' });

      expect(moved.roomsCleared).toBe(3);
      expect(moved.item).not.toHaveProperty('roomsCleared');
      expect(renamed).not.toHaveProperty('roomsCleared');
      expect(spies.updateRoutine.mock.calls[0][0]).toMatchObject({ locale: 'pt-BR' });
    });
  });
});

describe('RoutineService stock consumption (spec 186)', () => {
  const link = { itemId: 'item-1', position: 0, quantity: 0.2, unit: 'kilogram' as const };
  const snapshot = {
    description: 'Dog food',
    forecastEmptyDate: new Date('2026-12-30T00:00:00.000Z'),
    forecastStatus: 'OK',
    id: 'item-1',
    owner: 'USER',
    ownerId: 'user-1',
    quantity: 1,
    unit: 'kilogram',
  };
  const linked = { stockLinks: [link], stockMode: RoutineStockMode.AUTO };

  function occurrence(stock: Record<string, unknown> = noStock) {
    return {
      dueDate: '2026-12-21',
      mark: markFixture(),
      state: 'DONE',
      stock,
      task: dayTaskFixture(linked),
      week: null,
    };
  }

  it('SHOULD take the stock out in the transaction of the mark AND answer the consumption (AC 161)', async () => {
    const service = await setup();
    const order: string[] = [];

    spies.runInTransaction.mockImplementation(async (work: () => Promise<unknown>) => {
      order.push('begin');
      const result = await work();

      order.push('commit');

      return result;
    });
    spies.setMark.mockImplementation(async () => {
      order.push('mark');

      return occurrence({
        consumes: [{ itemId: 'item-1', linkUnit: 'kilogram', quantity: 0.2 }],
        gestureId: 'gesture-1',
        links: [link],
        mode: 'AUTO',
        revertGestureId: null,
        skipped: [],
      });
    });
    stockSpies.applyMark.mockImplementation(async () => {
      order.push('consume');

      return {
        restored: null,
        results: [
          {
            consumed: 0.2,
            description: 'Dog food',
            fromExpiredLot: false,
            itemId: 'item-1',
            outOfStock: false,
            remaining: 1,
            requested: 0.2,
            unit: 'kilogram',
          },
        ],
      };
    });
    stockSpies.snapshots.mockResolvedValue(new Map([['item-1', snapshot]]));

    const result = await service.setMark('user-1', 'task-1', '2026-12-21', { status: 'DONE' });

    expect(order).toEqual(['begin', 'mark', 'consume', 'commit']);
    expect(spies.runInTransaction).toHaveBeenCalledTimes(1);
    expect(result.consumption).toEqual([
      {
        consumed: '0.200',
        description: 'Dog food',
        fromExpiredLot: false,
        itemId: 'item-1',
        outOfStock: false,
        remaining: '1.000',
        requested: '0.200',
        unit: 'kilogram',
      },
    ]);
    expect(result).not.toHaveProperty('restored');
    expect(result.item.stockItems[0]).toMatchObject({ quantity: '0.200', stockQuantity: '1.000' });
    expect(stockSpies.applyMark).toHaveBeenCalledWith(
      expect.objectContaining({ markId: 'mark-1', taskId: 'task-1', userId: 'user-1' }),
    );
  });

  it('SHOULD reject the mark when the consumption fails (the transaction rolls back)', async () => {
    const service = await setup();

    spies.setMark.mockResolvedValue(occurrence({ ...noStock, consumes: [{ itemId: 'item-1' }] }));
    stockSpies.applyMark.mockRejectedValue(new Error('stock down'));

    await expect(service.setMark('user-1', 'task-1', '2026-12-21', {})).rejects.toThrow(
      'stock down',
    );
    expect(spies.runInTransaction).toHaveBeenCalledTimes(1);
  });

  it('SHOULD list the item the person skipped AND answer restored on DONE -> SKIPPED', async () => {
    const service = await setup();

    spies.setMark.mockResolvedValue(
      occurrence({
        ...noStock,
        links: [link],
        revertGestureId: 'gesture-1',
        skipped: [{ itemId: 'item-1', reason: 'USER' }],
      }),
    );
    stockSpies.applyMark.mockResolvedValue({
      restored: [{ description: 'Dog food', itemId: 'item-1', quantity: 0.2, unit: 'kilogram' }],
      results: [],
    });
    stockSpies.snapshots.mockResolvedValue(new Map([['item-1', snapshot]]));

    const result = await service.setMark('user-1', 'task-1', '2026-12-21', {});

    expect(result.consumption).toEqual([
      expect.objectContaining({ consumed: '0.000', itemId: 'item-1', skipped: 'USER' }),
    ]);
    expect(result.restored).toEqual([
      { description: 'Dog food', itemId: 'item-1', quantity: '0.200', unit: 'kilogram' },
    ]);
  });

  it('SHOULD read no snapshot for the mark of a task without links', async () => {
    const service = await setup();

    spies.setMark.mockResolvedValue({ ...occurrence(), task: dayTaskFixture() });

    const result = await service.setMark('user-1', 'task-1', '2026-12-21', {});

    expect(stockSpies.snapshots).toHaveBeenCalledWith([], owners);
    expect(result.consumption).toEqual([]);
  });

  it('SHOULD revert the gesture when a mark is deleted AND keep answering nothing', async () => {
    const service = await setup();

    spies.deleteMark.mockResolvedValue({
      deleted: true,
      nextDueDate: null,
      revertGestureId: 'gesture-1',
    });

    await expect(service.deleteMark('user-1', 'task-1', '2026-12-21')).resolves.toBeUndefined();
    expect(stockSpies.revert).toHaveBeenCalledWith('gesture-1', owners);

    stockSpies.revert.mockClear();
    spies.deleteMark.mockResolvedValue({ deleted: true, nextDueDate: null, revertGestureId: null });
    await service.deleteMark('user-1', 'task-1', '2026-12-21');
    expect(stockSpies.revert).not.toHaveBeenCalled();
  });

  it('SHOULD build the facts, sync the demand AND answer the links on a task write', async () => {
    const service = await setup();
    const facts = new Map([['item-1', { owner: 'USER', ownerId: 'user-1', unit: 'kilogram' }]]);
    const task = taskFixture({ stockLinks: [link] });

    stockSpies.facts.mockResolvedValue(facts);
    stockSpies.snapshots.mockResolvedValue(new Map([['item-1', snapshot]]));
    spies.createTask.mockResolvedValue(task);
    spies.updateTask.mockResolvedValue(task);

    const created = await service.createTask('user-1', 'routine-1', {
      stockItems: [{ itemId: 'item-1', quantity: '0.2' }],
    });
    await service.updateTask('user-1', 'task-1', { stockItems: [] });

    expect(spies.createTask.mock.calls[0][0].stockFacts).toBe(facts);
    expect(stockSpies.syncDemands).toHaveBeenCalledWith([task.id], expect.any(String));
    expect(created.item.stockItems[0]).toMatchObject({
      forecastEmptyDate: '2026-12-30',
      itemId: 'item-1',
      state: 'OK',
      timesLeft: 5,
    });
    expect(stockSpies.syncDemands).toHaveBeenCalledTimes(2);
  });

  it('SHOULD sync no demand for a task write without links', async () => {
    const service = await setup();

    spies.createTask.mockResolvedValue(taskFixture());
    await service.createTask('user-1', 'routine-1', {});

    expect(stockSpies.syncDemands).toHaveBeenCalledWith([], expect.any(String));
  });

  it('SHOULD sync the demand of the tasks a delete, an archive and a move report', async () => {
    const service = await setup();

    spies.deleteTask.mockResolvedValue({ taskIds: ['task-1'] });
    spies.deleteRoutine.mockResolvedValue({ deleted: 1, taskIds: ['task-2'] });
    await service.deleteTask('user-1', 'task-1');
    await service.delete('user-1', 'routine-1');

    expect(stockSpies.syncDemands).toHaveBeenCalledWith(['task-1'], expect.any(String));
    expect(stockSpies.syncDemands).toHaveBeenCalledWith(['task-2'], expect.any(String));

    spies.updateRoutine.mockResolvedValue({
      ...summary({ owner: 'FAMILY', ownerId: 'fam-1' }),
      needsStockRelink: true,
      roomsCleared: 0,
      taskIds: ['task-3'],
    });
    stockSpies.relink.mockResolvedValue([
      { itemName: 'Dog food', taskId: 'task-3', taskName: 'Feed' },
    ]);

    const moved = await service.update('user-1', 'routine-1', {
      ownerId: 'fam-1',
      ownerType: 'FAMILY',
    });

    expect(stockSpies.relink).toHaveBeenCalledWith(
      expect.objectContaining({
        routineId: 'routine-1',
        targetOwner: { owner: 'FAMILY', ownerId: 'fam-1' },
      }),
    );
    expect(moved.stockLinksCleared).toEqual([
      { itemName: 'Dog food', taskId: 'task-3', taskName: 'Feed' },
    ]);
    expect(stockSpies.syncDemands).toHaveBeenCalledWith(['task-3'], expect.any(String));
    expect(moved).not.toHaveProperty('needsStockRelink');
  });

  it('SHOULD read the stock ONCE for the day AND not at all without links', async () => {
    const service = await setup();
    const empty = {
      date: '2026-12-21',
      incomingRequests: 0,
      items: [],
      nobodyLeft: new Set(),
      previous: [],
      previousTotal: 0,
      routines: new Map(),
      summary: { done: 0, due: 0, maintenanceOverdue: 0, myOverdue: 0, skipped: 0 },
      upcoming: [],
      weekGoals: [],
    };

    spies.day.mockResolvedValue(empty);
    await service.day('user-1', {});

    expect(stockSpies.snapshots).toHaveBeenCalledTimes(1);

    const item = {
      canRequest: false,
      dueDate: '2026-12-21',
      mark: null,
      missedOn: null,
      request: null,
      state: 'PENDING',
      task: dayTaskFixture(linked),
    };

    spies.day.mockResolvedValue({ ...empty, items: [item, item] });
    stockSpies.snapshots.mockResolvedValue(new Map([['item-1', snapshot]]));

    const day = await service.day('user-1', {});

    expect(stockSpies.snapshots).toHaveBeenCalledTimes(2);
    expect(stockSpies.snapshots.mock.calls[1][0]).toHaveLength(2);
    expect(day.items[0]).toMatchObject({ stockMode: 'AUTO' });
    expect(day.items[0].stockItems[0]).not.toHaveProperty('forecastEmptyDate');
    expect(JSON.stringify(day)).not.toMatch(/email|creator/i);
  });
});

// Spec 188: a task drives a recurring expense; the seam (`RoutineTaskExpenseService`) is mocked, the wiring is what is checked.
describe('RoutineService expense plan (spec 188)', () => {
  const plan = {
    accountId: '11111111-1111-4111-8111-111111111111',
    categoryId: '22222222-2222-4222-8222-222222222222',
    value: 35_000,
  };
  const planOutput = {
    accountId: plan.accountId,
    categoryId: plan.categoryId,
    creditCardId: null,
    currency: 'BRL',
    description: 'Pest control',
    nextDate: '2027-03-12',
    notes: null,
    recurrenceId: '33333333-3333-4333-8333-333333333333',
    status: 'ACTIVE' as const,
    tagIds: [],
    value: 35_000,
  };
  const clock = { minutes: expect.any(Number), today: expect.any(String) };

  it('SHOULD peel the plan off the body, write it in the transaction of the task AND answer it', async () => {
    const service = await setup();

    spies.createTask.mockResolvedValue(taskFixture({ id: 'task-1' }));
    expenseSpies.plansForTasks.mockResolvedValue(new Map([['task-1', planOutput]]));

    const result = await service.createTask('user-1', 'routine-1', {
      expensePlan: plan,
      name: 'Pest',
    });

    expect(spies.createTask.mock.calls[0][0]).not.toHaveProperty('expensePlan');
    expect(expenseSpies.applyPlan).toHaveBeenCalledWith({
      accessibleOwners: owners,
      clock,
      plan,
      taskId: 'task-1',
    });
    expect(result.item.expensePlan).toEqual(planOutput);
    expect(spies.runInTransaction).toHaveBeenCalledTimes(1);
  });

  it('SHOULD refuse a plan with both sources or a zero value (400) AND write nothing', async () => {
    const service = await setup();

    await expect(
      service.createTask('user-1', 'routine-1', {
        expensePlan: { ...plan, creditCardId: '44444444-4444-4444-8444-444444444444' },
      }),
    ).rejects.toThrow();
    await expect(
      service.createTask('user-1', 'routine-1', { expensePlan: { ...plan, value: 0 } }),
    ).rejects.toThrow();
    expect(spies.createTask).not.toHaveBeenCalled();
    expect(expenseSpies.applyPlan).not.toHaveBeenCalled();
  });

  it('SHOULD answer a null plan for a task created without one AND read no plan', async () => {
    const service = await setup();

    spies.createTask.mockResolvedValue(taskFixture());

    const result = await service.createTask('user-1', 'routine-1', { name: 'Trash' });

    expect(result.item.expensePlan).toBeNull();
    expect(expenseSpies.applyPlan).not.toHaveBeenCalled();
    expect(expenseSpies.plansForTasks).not.toHaveBeenCalled();
  });

  it('SHOULD change only the plan WHEN the body carries nothing else (no empty task update)', async () => {
    const service = await setup();

    expenseSpies.writableTask.mockResolvedValue(taskFixture({ id: 'task-1' }));
    expenseSpies.plansForTasks.mockResolvedValue(new Map([['task-1', planOutput]]));

    const result = await service.updateTask('user-1', 'task-1', { expensePlan: plan });

    expect(spies.updateTask).not.toHaveBeenCalled();
    expect(expenseSpies.writableTask).toHaveBeenCalledWith({
      accessibleOwners: owners,
      clock,
      taskId: 'task-1',
    });
    expect(expenseSpies.applyPlan).toHaveBeenCalledWith(
      expect.objectContaining({ plan, taskId: 'task-1' }),
    );
    expect(result.item.expensePlan).toEqual(planOutput);
  });

  it('SHOULD end the plan WHEN the request removes it (null) or archives the task AND re-sync any other edit', async () => {
    const service = await setup();

    spies.updateTask.mockResolvedValue(taskFixture({ id: 'task-1' }));
    expenseSpies.writableTask.mockResolvedValue(taskFixture({ id: 'task-1' }));

    await service.updateTask('user-1', 'task-1', { expensePlan: null });
    expect(expenseSpies.endForTask).toHaveBeenLastCalledWith(['task-1'], 'PLAN_REMOVED');

    await service.updateTask('user-1', 'task-1', { archived: true });
    expect(expenseSpies.endForTask).toHaveBeenLastCalledWith(['task-1'], 'TASK_ARCHIVED');

    await service.updateTask('user-1', 'task-1', { archived: false });
    expect(expenseSpies.endForTask).toHaveBeenCalledTimes(2);
    expect(expenseSpies.syncAfterTaskWrite).not.toHaveBeenCalled();

    await service.updateTask('user-1', 'task-1', { name: 'Renamed' });
    expect(expenseSpies.syncAfterTaskWrite).toHaveBeenCalledWith({
      accessibleOwners: owners,
      clock,
      taskId: 'task-1',
    });
    expect(spies.updateTask.mock.calls[2][0]).not.toHaveProperty('expensePlan');
  });

  it('SHOULD roll the task write back WHEN the plan is refused (one transaction)', async () => {
    const service = await setup();

    spies.updateTask.mockResolvedValue(taskFixture({ id: 'task-1' }));
    expenseSpies.syncAfterTaskWrite.mockRejectedValue(new Error('EXPENSE_PLAN_REMOVE_FIRST'));

    await expect(service.updateTask('user-1', 'task-1', { frequency: {} })).rejects.toThrow(
      'EXPENSE_PLAN_REMOVE_FIRST',
    );
    expect(spies.runInTransaction).toHaveBeenCalledTimes(1);
  });

  it('SHOULD release the plans BEFORE deleting a task or a routine', async () => {
    const service = await setup();
    const order: string[] = [];

    expenseSpies.endForTask.mockImplementation(async () => {
      order.push('end task');
    });
    expenseSpies.endForRoutine.mockImplementation(async () => {
      order.push('end routine');
    });
    spies.deleteTask.mockImplementation(async () => {
      order.push('delete task');

      return { taskIds: [] };
    });
    spies.deleteRoutine.mockImplementation(async () => {
      order.push('delete routine');

      return { deleted: 1, taskIds: [] };
    });

    await service.deleteTask('user-1', 'task-1');
    await service.delete('user-1', 'routine-1');

    expect(order).toEqual(['end task', 'delete task', 'end routine', 'delete routine']);
    expect(expenseSpies.endForTask).toHaveBeenCalledWith(['task-1'], 'PLAN_REMOVED', true);
    expect(expenseSpies.endForRoutine).toHaveBeenCalledWith('routine-1', 'PLAN_REMOVED', true);
  });

  it('SHOULD end the plans of a routine that moves (and say how many) AND of one that is archived', async () => {
    const service = await setup();

    spies.updateRoutine.mockResolvedValue({
      ...summary({ owner: 'FAMILY', ownerId: 'fam-1' }),
      roomsCleared: 0,
    });
    expenseSpies.endForRoutine.mockResolvedValue(2);

    const moved = await service.update('user-1', 'routine-1', {
      ownerId: 'fam-1',
      ownerType: 'FAMILY',
    });

    expect(expenseSpies.endForRoutine).toHaveBeenCalledWith('routine-1', 'OWNER_MOVED');
    expect(moved.expensePlansEnded).toBe(2);

    expenseSpies.endForRoutine.mockClear();
    spies.updateRoutine.mockResolvedValue({ ...summary(), roomsCleared: 0 });

    const archived = await service.update('user-1', 'routine-1', { archived: true });

    expect(expenseSpies.endForRoutine).toHaveBeenCalledWith('routine-1', 'ROUTINE_ARCHIVED');
    expect(archived).not.toHaveProperty('expensePlansEnded');

    expenseSpies.endForRoutine.mockClear();
    await service.update('user-1', 'routine-1', { name: 'Other' });
    expect(expenseSpies.endForRoutine).not.toHaveBeenCalled();
  });

  it('SHOULD hand the seam the mark, the previous one AND the open date, and answer the created expense', async () => {
    const service = await setup();
    const created = { currency: 'BRL', date: '2026-12-21', rowId: 'row-1', value: 35_000 };
    const previous = { doneOn: '2026-12-20', expenseRowId: null, status: 'SKIPPED' };

    spies.setMark.mockResolvedValue({
      dueDate: '2026-12-21',
      mark: markFixture({ taskId: 'task-1' }),
      previousMark: previous,
      state: 'DONE',
      stock: noStock,
      task: dayTaskFixture({ id: 'task-1' }),
      week: null,
    });
    expenseSpies.beforeMark.mockResolvedValue({ active: true, openDate: '2026-12-21' });
    expenseSpies.applyMark.mockResolvedValue({ expense: created });
    expenseSpies.plansForTasks.mockResolvedValue(new Map([['task-1', planOutput]]));

    const result = await service.setMark('user-1', 'task-1', '2026-12-21', { status: 'DONE' });

    expect(expenseSpies.applyMark).toHaveBeenCalledWith({
      accessibleOwners: owners,
      active: true,
      clock,
      dueDate: '2026-12-21',
      mark: expect.objectContaining({ status: 'DONE' }),
      openDate: '2026-12-21',
      previous,
      taskId: 'task-1',
    });
    expect(result.expense).toEqual(created);
    expect(result.item.expensePlan).toEqual({ currency: 'BRL', status: 'ACTIVE', value: 35_000 });
  });

  it('SHOULD leave the answer of a mark of a task without a plan as before (no expense, no plan read)', async () => {
    const service = await setup();

    spies.setMark.mockResolvedValue({
      dueDate: '2026-12-21',
      mark: markFixture(),
      previousMark: null,
      state: 'DONE',
      stock: noStock,
      task: dayTaskFixture(),
      week: null,
    });

    const result = await service.setMark('user-1', 'task-1', '2026-12-21', { status: 'DONE' });

    expect(result).not.toHaveProperty('expense');
    expect(result.item.expensePlan).toBeNull();
    expect(expenseSpies.plansForTasks).not.toHaveBeenCalled();
  });

  it('SHOULD give back the row of an undone mark AND let a paid row abort the whole undo', async () => {
    const service = await setup();

    spies.deleteMark.mockResolvedValue({
      deleted: true,
      expenseRowId: 'row-1',
      nextDueDate: null,
      revertGestureId: null,
    });

    await service.deleteMark('user-1', 'task-1', '2026-12-21');
    expect(expenseSpies.applyUndo).toHaveBeenCalledWith({
      accessibleOwners: owners,
      clock,
      expenseRowId: 'row-1',
      taskId: 'task-1',
    });

    expenseSpies.applyUndo.mockRejectedValue(new Error('EXPENSE_ROW_PAID'));
    await expect(service.deleteMark('user-1', 'task-1', '2026-12-21')).rejects.toThrow(
      'EXPENSE_ROW_PAID',
    );
  });

  it('SHOULD skip several dates in one transaction AND re-sync the series', async () => {
    const service = await setup();

    spies.skipBatch.mockResolvedValue([]);

    await service.skipBatch('user-1', 'task-1', { dueDates: ['2026-12-20'] });

    expect(spies.runInTransaction).toHaveBeenCalledTimes(1);
    expect(expenseSpies.syncAfterTaskWrite).toHaveBeenCalledWith({
      accessibleOwners: owners,
      clock,
      strict: false,
      taskId: 'task-1',
    });
  });

  it('SHOULD carry the planned value of every task on screen with ONE plan read', async () => {
    const service = await setup();
    const item = {
      canRequest: false,
      dueDate: '2026-12-21',
      mark: null,
      missedOn: null,
      request: null,
      state: 'PENDING',
      task: dayTaskFixture({ id: 'task-1' }),
    };

    spies.day.mockResolvedValue({
      date: '2026-12-21',
      incomingRequests: 0,
      items: [item, { ...item, task: dayTaskFixture({ id: 'task-2' }) }],
      nobodyLeft: new Set(),
      previous: [],
      previousTotal: 0,
      routines: new Map(),
      summary: { done: 0, due: 0, maintenanceOverdue: 0, myOverdue: 0, skipped: 0 },
      upcoming: [],
      weekGoals: [],
    });
    expenseSpies.plansForTasks.mockResolvedValue(new Map([['task-1', planOutput]]));

    const day = await service.day('user-1', {});

    expect(expenseSpies.plansForTasks).toHaveBeenCalledTimes(1);
    expect(expenseSpies.plansForTasks).toHaveBeenCalledWith(['task-1', 'task-2']);
    expect(day.items[0].expensePlan).toEqual({ currency: 'BRL', status: 'ACTIVE', value: 35_000 });
    expect(day.items[1].expensePlan).toBeNull();
  });
});

// Spec 189: points on the occurrence reads and the goal-reached notice of a mark; the points read and notices are mocked.
describe('RoutineService points (spec 189)', () => {
  const familyRoutine = {
    archived: false,
    color: '#4F5BD5',
    icon: 'clock-outline',
    id: 'routine-1',
    name: 'House',
    ownerId: 'fam-1',
    ownerType: 'FAMILY' as const,
  };
  const enabled = {
    families: [
      {
        familyId: 'fam-1',
        goal: { earned: 1240, points: 1500, reached: false, reward: 'Dinner out' },
      },
    ],
    requestsToAnswer: 2,
  };
  function item(mark: unknown = null, ownerType: 'FAMILY' | 'USER' = 'FAMILY') {
    return {
      canRequest: false,
      dueDate: '2026-12-21',
      mark,
      missedOn: null,
      request: null,
      state: 'PENDING',
      task: dayTaskFixture({
        id: 'task-1',
        routine: {
          ...familyRoutine,
          ownerId: ownerType === 'FAMILY' ? 'fam-1' : 'user-1',
          ownerType: ownerType as OwnerType,
        },
        weight: 3,
      }),
    };
  }
  function dayData(items: unknown[]) {
    return {
      date: '2026-12-21',
      incomingRequests: 0,
      items,
      nobodyLeft: new Set(),
      previous: [],
      previousTotal: 0,
      routines: new Map(),
      summary: { done: 0, due: 0, maintenanceOverdue: 0, myOverdue: 0, skipped: 0 },
      upcoming: [],
      weekGoals: [],
    };
  }

  it('SHOULD carry the predicted points of a family task WHEN the family has points on AND the badge count', async () => {
    const service = await setup();

    pointsSpies.toAnswer.mockResolvedValue(enabled);
    spies.day.mockResolvedValue(
      dayData([
        item(),
        item(null, 'USER'),
        item({ markedAt: new Date(), points: 35, status: 'DONE' }),
        item({ markedAt: new Date(), points: null, status: 'SKIPPED' }),
      ]),
    );

    const day = await service.day('user-1', {});

    expect(pointsSpies.toAnswer).toHaveBeenCalledTimes(1);
    expect(day.items.map((row) => row.points)).toEqual([20, undefined, 35, undefined]);
    expect(day.summary.pointsRequestsToAnswer).toBe(2);
  });

  it('SHOULD carry no points AND no badge field WHEN no family has points on', async () => {
    const service = await setup();

    spies.day.mockResolvedValue(dayData([item()]));

    const day = await service.day('user-1', {});

    expect(day.items[0]).not.toHaveProperty('points');
    expect(day.summary).not.toHaveProperty('pointsRequestsToAnswer');
  });

  it('SHOULD answer the goal line AND the requests on the Home card only WHEN a family has points on', async () => {
    const service = await setup();
    const base = dayTaskFixture({ id: 'task-1', weight: 4 });
    const pending = {
      mark: null,
      ownerUserId: 'user-1',
      state: 'PENDING',
      task: { ...base, routine: { ...familyRoutine } },
      week: null,
    };
    const home = {
      hasRoutines: true,
      pending: [pending],
      pendingTotal: 1,
      summary: { done: 0, due: 1, incomingRequests: 0, myOverdue: 0, skipped: 0, tomorrowDue: 0 },
      today: '2026-12-24',
      weekGoals: [],
      weekGoalsTotal: 0,
    };

    spies.home.mockResolvedValue(home);

    expect(await service.home('user-1', {})).not.toHaveProperty('points');

    pointsSpies.toAnswer.mockResolvedValue(enabled);

    const result = await service.home('user-1', {});

    expect(result.points).toEqual(enabled);
    expect(result.pending[0].points).toBe(35);
  });

  it('SHOULD tell every member once in the transaction of the mark that crossed the goal', async () => {
    const service = await setup();
    const goalReached = {
      earned: 1500,
      familyId: 'fam-1',
      goalPoints: 1500,
      month: '2026-12',
      reward: 'Dinner out',
    };

    spies.setMark.mockResolvedValue({
      ...item({ doneById: 'user-1', markedAt: new Date(), points: 20, status: 'DONE' }),
      goalReached,
      previousMark: null,
      stock: noStock,
    });

    const result = await service.setMark('user-1', 'task-1', '2026-12-21', { status: 'DONE' });

    expect(pointsSpies.notifyGoalReached).toHaveBeenCalledTimes(1);
    expect(pointsSpies.notifyGoalReached).toHaveBeenCalledWith(
      'user-1',
      goalReached,
      expect.any(Date),
    );
    expect(result.item.points).toBe(20);
  });

  it('SHOULD NOT send a goal notice WHEN the mark did not cross it', async () => {
    const service = await setup();

    spies.setMark.mockResolvedValue({
      ...item({ doneById: 'user-1', markedAt: new Date(), points: 20, status: 'DONE' }),
      previousMark: null,
      stock: noStock,
    });
    await service.setMark('user-1', 'task-1', '2026-12-21', { status: 'DONE' });

    expect(pointsSpies.notifyGoalReached).not.toHaveBeenCalled();
  });
});

describe('goal tasks (spec 191)', () => {
  const goal = { amountCents: 800, stepCents: 100, unit: 'GLASSES' as never, unitLabel: null };
  const dueDate = '2026-12-21';

  it('SHOULD refuse a client body that carries source (400) and never call the use case', async () => {
    const service = await setup();

    await expect(
      service.setMark('user-1', 'task-1', dueDate, { source: 'GOAL', status: 'DONE' }),
    ).rejects.toThrow(BadRequestException);
    expect(spies.setMark).not.toHaveBeenCalled();
  });

  it('SHOULD re-apply the goal DONE in the same transaction after deleting a SKIPPED mark at the goal', async () => {
    const service = await setup();

    spies.deleteMark.mockResolvedValue({
      deleted: true,
      deletedStatus: 'SKIPPED',
      expenseRowId: null,
      hadGoal: true,
      nextDueDate: null,
      revertGestureId: null,
    });
    goalSpies.days.mockResolvedValue(
      new Map([
        ['task-1|2026-12-21', goalDayFixture({ dueDate, goalCents: 800, totalCents: 800 })],
      ]),
    );
    spies.setMark.mockResolvedValue({
      dueDate,
      mark: markFixture(),
      state: 'DONE',
      stock: noStock,
      task: dayTaskFixture(),
      week: null,
    });
    await service.deleteMark('user-1', 'task-1', dueDate);

    expect(spies.runInTransaction).toHaveBeenCalledTimes(1);
    expect(spies.setMark).toHaveBeenCalledTimes(1);
    expect(spies.setMark.mock.calls[0][0]).toMatchObject({ source: 'GOAL', status: 'DONE' });
  });

  it('SHOULD not re-apply the DONE when the total is below the goal or the deleted mark was not a skip', async () => {
    const service = await setup();

    spies.deleteMark.mockResolvedValue({
      deleted: true,
      deletedStatus: 'SKIPPED',
      expenseRowId: null,
      hadGoal: true,
      nextDueDate: null,
      revertGestureId: null,
    });
    goalSpies.days.mockResolvedValue(
      new Map([
        ['task-1|2026-12-21', goalDayFixture({ dueDate, goalCents: 800, totalCents: 500 })],
      ]),
    );
    await service.deleteMark('user-1', 'task-1', dueDate);

    expect(spies.setMark).not.toHaveBeenCalled();
  });

  it('SHOULD undo the DONE of today in the same transaction when the goal goes from 8 to 10 with 8 logged', async () => {
    const service = await setup();

    spies.updateTask.mockResolvedValue({
      ...taskFixture({ goal: { ...goal, amountCents: 1000 } }),
      goalChanged: { after: { ...goal, amountCents: 1000 }, before: goal },
    });
    goalSpies.setDayGoal.mockResolvedValue({ transition: 'UNDO_DONE' });
    await service.updateTask('user-1', 'task-1', { goal: { amount: 10, unit: 'GLASSES' } });

    expect(spies.runInTransaction).toHaveBeenCalledTimes(1);
    expect(goalSpies.setDayGoal).toHaveBeenCalledWith({
      dueDate: expect.any(String),
      goalCents: 1000,
      taskId: 'task-1',
    });
    expect(spies.deleteMark).toHaveBeenCalledWith(
      expect.objectContaining({ source: 'GOAL', taskId: 'task-1' }),
    );
  });

  it('SHOULD mark today done when the goal goes from 10 to 8 with 8 logged', async () => {
    const service = await setup();

    spies.updateTask.mockResolvedValue({
      ...taskFixture({ goal }),
      goalChanged: { after: goal, before: { ...goal, amountCents: 1000 } },
    });
    goalSpies.setDayGoal.mockResolvedValue({ transition: 'MARK_DONE' });
    spies.setMark.mockResolvedValue({
      dueDate,
      mark: markFixture(),
      state: 'DONE',
      stock: noStock,
      task: dayTaskFixture(),
      week: null,
    });
    await service.updateTask('user-1', 'task-1', { goal: { amount: 8, unit: 'GLASSES' } });

    expect(spies.setMark.mock.calls[0][0]).toMatchObject({ source: 'GOAL', status: 'DONE' });
  });

  it('SHOULD not recompute today when the goal is removed or unchanged', async () => {
    const service = await setup();

    spies.updateTask.mockResolvedValue({
      ...taskFixture(),
      goalChanged: { after: null, before: goal },
    });
    await service.updateTask('user-1', 'task-1', { goal: null });
    spies.updateTask.mockResolvedValue(taskFixture({ goal }));
    await service.updateTask('user-1', 'task-1', { name: 'Other' });

    expect(goalSpies.setDayGoal).not.toHaveBeenCalled();
  });

  it('SHOULD read the goal days ONCE for the day and carry the goal of a goal task only', async () => {
    const service = await setup();
    const goalTask = dayTaskFixture({ goal, id: 'task-goal' });
    const plain = dayTaskFixture({ id: 'task-plain' });
    function occurrence(task: typeof goalTask) {
      return {
        canRequest: false,
        dueDate: '2026-12-23',
        mark: null,
        missedOn: null,
        override: null,
        ownerUserId: null,
        request: null,
        rotationNext: null,
        state: 'PENDING',
        task,
        turnUserId: null,
        week: null,
      };
    }

    spies.day.mockResolvedValue({
      date: '2026-12-23',
      incomingRequests: 0,
      items: [occurrence(goalTask), occurrence(plain)],
      nobodyLeft: new Set(),
      previous: [],
      previousTotal: 0,
      routines: new Map(),
      summary: { done: 0, due: 2, skipped: 0 },
      upcoming: [],
      weekGoals: [],
    });
    goalSpies.days.mockResolvedValue(
      new Map([
        [
          'task-goal|2026-12-23',
          goalDayFixture({ dueDate: '2026-12-23', taskId: 'task-goal', totalCents: 250 }),
        ],
      ]),
    );

    const result = await service.day('user-1', {});

    expect(goalSpies.days).toHaveBeenCalledTimes(1);
    expect(goalSpies.days).toHaveBeenCalledWith({
      pairs: [{ dueDate: '2026-12-23', taskId: 'task-goal' }],
    });
    expect(result.items[0].goal).toMatchObject({ goal: 8, step: 1, total: 2.5 });
    expect(result.items[1].goal).toBeUndefined();
  });

  it('SHOULD read the goal series ONCE for the history of a goal task and carry each day goal', async () => {
    const service = await setup();
    const task = taskFixture({ goal });

    spies.users.mockResolvedValue([]);
    spies.taskHistory.mockResolvedValue({
      countFrom: '2026-12-01',
      days: [
        {
          date: '2026-12-21',
          kind: 'DUE',
          mark: null,
          ownerUserId: null,
          state: 'OVERDUE',
        },
      ],
      goalWindow: { dueDates: ['2026-12-21'], skippedDates: [] },
      month: '2026-12',
      period: '30D',
      range: { firstMonth: '2026-12', lastMonth: '2026-12' },
      readOnly: false,
      routine: routineFixture(),
      stats: null,
      task,
      today: '2026-12-23',
      userIds: [],
      window: { archivedOn: null },
    });
    goalSpies.series.mockResolvedValue({
      series: { average: 5, currentGoal: 8, days: [{ date: '2026-12-21', goal: 8, total: 5 }] },
      stored: [goalDayFixture({ dueDate: '2026-12-21', goalCents: 800, totalCents: 500 })],
    });

    const result = await service.taskHistory('user-1', 'task-1', {});

    expect(goalSpies.series).toHaveBeenCalledTimes(1);
    expect(goalSpies.series.mock.calls[0][0]).toMatchObject({
      currentGoalCents: 800,
      dueDates: ['2026-12-21'],
      taskId: 'task-1',
    });
    expect(result.goalSeries).toEqual({
      average: 5,
      currentGoal: 8,
      days: [{ date: '2026-12-21', goal: 8, total: 5 }],
    });
    expect(result.days[0].goal).toMatchObject({ goal: 8, total: 5 });
    expect(result.task.goal).toEqual({ amount: 8, step: 1, unit: 'GLASSES' });
  });

  it('SHOULD make no goal read for the history of a task that takes no goal', async () => {
    const service = await setup();

    spies.users.mockResolvedValue([]);
    spies.taskHistory.mockResolvedValue({
      countFrom: '2026-12-01',
      days: [],
      goalWindow: null,
      month: '2026-12',
      period: '30D',
      range: { firstMonth: '2026-12', lastMonth: '2026-12' },
      readOnly: false,
      routine: routineFixture(),
      stats: null,
      task: taskFixture(),
      today: '2026-12-23',
      userIds: [],
      window: { archivedOn: null },
    });

    const result = await service.taskHistory('user-1', 'task-1', {});

    expect(goalSpies.series).not.toHaveBeenCalled();
    expect(result.goalSeries).toBeUndefined();
  });
});
