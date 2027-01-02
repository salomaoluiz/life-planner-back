import { BadRequestException, Injectable } from '@nestjs/common';

import { RoutineCreatedApiType } from '@api/routine/v1/dto/routine-template.dto';
import {
  AlertApiType,
  BalanceApiType,
  DayApiType,
  ExpensePlanBodyApiSchema,
  ExpensePlanSummaryApiType,
  HomeApiType,
  MarkItemApiType,
  OccurrenceApiType,
  OverdueApiType,
  OverrideApiType,
  PersonReportApiType,
  ReportApiType,
  RoutineDetailApiType,
  RoutineItemApiType,
  RoutineNoticesApiType,
  RoutineNoticesTodayApiType,
  RoutinesApiType,
  SkipBatchApiType,
  SwapOccurrenceApiType,
  SwapRequestApiType,
  TaskHistoryApiType,
  TaskItemApiType,
  TaskTurnsApiType,
  WeekApiType,
} from '@api/routine/v1/dto/routine.dto';
import { RoutineCommentService } from '@api/routine/v1/routine-comment.service';
import { goalOf, historyGoalOf } from '@api/routine/v1/routine-goal-output';
import {
  roomsInUse,
  StockSnapshots,
  toConsumptionOutput,
  toHomeLinks,
  toLinkLiteOutput,
  toLinksOutput,
  toMaintenanceOutput,
  toRestoredOutput,
  toRoutineOutput,
  toTaskOutput,
} from '@api/routine/v1/routine-output';
import { RoutinePointsService } from '@api/routine/v1/routine-points.service';
import { RoutineStockService } from '@api/routine/v1/routine-stock.service';
import {
  ExpensePlanBody,
  RoutineTaskExpenseService,
  toPlanSummary,
} from '@api/routine/v1/routine-task-expense.service';
import { RoutineTemplateService } from '@api/routine/v1/routine-template.service';
import { GetFamilyMembersUseCase } from '@family/application/use-case/GetFamilyMembersUseCase';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { FamilyMemberStatus } from '@family/domain/enum';
import { CountRoutineRowsUseCase } from '@finance/application/use-case/CountRoutineRowsUseCase';
import { GetCategoryIconsUseCase } from '@finance/application/use-case/GetCategoryIconsUseCase';
import { CreateEventNoticesUseCase } from '@notification/application/use-case/CreateEventNoticesUseCase';
import { FindNotificationUsersUseCase } from '@notification/application/use-case/FindNotificationUsersUseCase';
import { GetNotificationPreferencesUseCase } from '@notification/application/use-case/GetNotificationPreferencesUseCase';
import { NotificationItemInput } from '@notification/domain/entity/NotificationItem';
import { NotificationPreferences } from '@notification/domain/entity/NotificationPreferences';
import { NOTIFICATION_TYPE_GROUPS } from '@notification/domain/enum';
import { localToInstant, timeOfMinute } from '@notification/domain/service/NotificationClock';
import { previewTitle } from '@notification/domain/service/RoutineNoticeCopy';
import { RoutineSwapNoticeCopy } from '@notification/domain/service/RoutineSwapNoticeCopy';
import { resolveScope } from '@routine/application/service/ReportScope';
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
import {
  GetPointsRequestsToAnswerUseCase,
  PointsContext,
} from '@routine/application/use-case/GetPointsRequestsToAnswerUseCase';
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
import {
  UpdatedTask,
  UpdateRoutineTaskUseCase,
} from '@routine/application/use-case/UpdateRoutineTaskUseCase';
import { UpdateRoutineUseCase } from '@routine/application/use-case/UpdateRoutineUseCase';
import { DayTask } from '@routine/domain/entity/DayTask';
import { OwnerAccess } from '@routine/domain/entity/OwnerAccess';
import {
  goalDayKey,
  RoutineGoalDay,
  RoutineTaskGoal,
} from '@routine/domain/entity/RoutineGoalEntity';
import { RoutineSwapRequestEntity } from '@routine/domain/entity/RoutineSwapRequestEntity';
import { RoutineTaskMarkEntity } from '@routine/domain/entity/RoutineTaskMarkEntity';
import { RoutineTurnOverride } from '@routine/domain/entity/RoutineTurnOverride';
import {
  ALERT_DUE_DATES_MAX,
  GOAL_CHART_DAYS,
  HistoryPeriod,
  OccurrenceStateValue,
  ReportFilter,
  ReportKind,
  RoutineFrequencyKind,
  RoutineMarkStatus,
  RoutineSkipReasonKey,
  RoutineSwapKind,
  RoutineSwapStatus,
  RoutineTimeKind,
  RoutineWeekPersonKind,
} from '@routine/domain/enum';
import { muteKey, SwapTaskRef } from '@routine/domain/repository';
import { OccurrenceData } from '@routine/domain/service/DayOccurrences';
import {
  addDays,
  clockIn,
  LocalClock,
  monthBounds,
  resolveTimeZone,
} from '@routine/domain/service/LocalDay';
import { markId } from '@routine/domain/service/MarkRules';
import { OverdueAlert, OverdueEntry } from '@routine/domain/service/OverdueList';
import { forWeight } from '@routine/domain/service/RoutinePoints';
import { effectiveStatus } from '@routine/domain/service/SwapExpiry';
import { eligibleRecipients } from '@routine/domain/service/SwapRules';
import { orderPeople } from '@routine/domain/service/WeekOccurrences';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { Database } from '@shared/infra/db/Database';
import { validate } from '@shared/infra/validation';
import { FindUsersByIdsUseCase } from '@user/application/use-case/FindUsersByIdsUseCase';

type Body = Record<string, unknown>;

// Spec 191: what the mark path needs from the caller (resolved once by the route).
export interface MarkContext {
  accessibleOwners: OwnerAccess[];
  clock: LocalClock;
  userId: string;
}

// Spec 188: `expensePlan` is validated here and peeled off the body the task use cases read (they refuse unknown fields).
// `undefined` = keep, `null` = remove, an object = set.
function splitExpensePlan(body: Body): { plan: ExpensePlanBody | null | undefined; rest: Body } {
  const { expensePlan, ...rest } = body;

  if (expensePlan === undefined || expensePlan === null) {
    return { plan: expensePlan, rest };
  }

  return { plan: validate(ExpensePlanBodyApiSchema, expensePlan), rest };
}
function toMarkOutput(mark: null | RoutineTaskMarkEntity): OccurrenceApiType['mark'] {
  return mark
    ? {
        doneById: mark.doneById,
        doneOn: mark.doneOn,
        id: mark.id,
        markedAt: mark.markedAt.toISOString(),
        markedById: mark.markedById,
        note: mark.note,
        skipReason: mark.skipReason,
        skipReasonKey: mark.skipReasonKey,
        status: mark.status,
        turnUserId: mark.turnUserId,
        weight: mark.weight,
      }
    : null;
}
// Spec 189 FR 9: the points of an occurrence, only for a family routine whose family has points on: the stored points of a marked
// one (absent when null), else what the mark would earn (the table of the task weight).
function pointsOf(
  task: DayTask,
  mark: null | RoutineTaskMarkEntity,
  families: ReadonlySet<string>,
): number | undefined {
  if (task.routine.ownerType !== OwnerType.FAMILY || !families.has(task.routine.ownerId)) {
    return undefined;
  }

  return mark ? (mark.points ?? undefined) : forWeight(task.weight, task.weight);
}
// Spec 190 FR 13: `comments` only when the occurrence has comments (count 0 is absent).
function commentsOf(
  counts: ReadonlyMap<string, { count: number; unread: boolean }>,
  taskId: string,
  dueDate: string,
): { comments?: { count: number; unread: boolean } } {
  const found = counts.get(`${taskId}|${dueDate}`);

  return found ? { comments: { count: found.count, unread: found.unread } } : {};
}
function toOccurrenceOutput(
  occurrence: OccurrenceData,
  nobodyLeft: ReadonlySet<string> = new Set(),
  now: Date = new Date(),
  snapshots: StockSnapshots = new Map(),
  plans: ReadonlyMap<string, ExpensePlanSummaryApiType> = new Map(),
  pointsFamilies: ReadonlySet<string> = new Set(),
  goals: ReadonlyMap<string, RoutineGoalDay> = new Map(),
): OccurrenceApiType {
  const { request, task } = occurrence;
  const points = pointsOf(task, occurrence.mark, pointsFamilies);

  return {
    canRequest: occurrence.canRequest,
    dueDate: occurrence.dueDate,
    expensePlan: plans.get(task.id) ?? null,
    ...goalOf(goals, task, occurrence.dueDate),
    maintenance: toMaintenanceOutput(task).value,
    mark: toMarkOutput(occurrence.mark),
    missedOn: occurrence.missedOn,
    override: occurrence.override
      ? {
          changedById: occurrence.override.changedById,
          previousUserId: occurrence.override.previousUserId,
          source: occurrence.override.source,
          userId: occurrence.override.userId,
        }
      : null,
    ownerUserId: occurrence.ownerUserId,
    ...(points === undefined ? {} : { points }),
    request: request
      ? {
          expiresAt: request.expiresAt.toISOString(),
          id: request.id,
          kind: request.kind,
          nobodyLeft: nobodyLeft.has(request.id),
          refusedById:
            request.status === RoutineSwapStatus.REFUSED ? request.resolvedById : undefined,
          status: effectiveStatus(request, now),
          targetUserId: request.targetUserId,
        }
      : null,
    roomId: task.room?.id ?? null,
    routineId: task.routineId,
    state: occurrence.state,
    stockItems: toLinkLiteOutput(task.stockLinks, snapshots),
    stockMode: task.stockMode,
    task: {
      assigneeIds: task.assigneeIds,
      assignmentMode: task.assignmentMode,
      frequencyKind: task.frequency.kind,
      name: task.name,
      rotationNext: occurrence.rotationNext,
      rotationUnit: task.rotation ? task.rotation.unit : null,
      time: task.time,
      weight: task.weight,
    },
    taskId: task.id,
    turnUserId: occurrence.turnUserId,
    week: occurrence.week,
  };
}
// Spec 179: ids only (never e-mails); the API caps the dates, `count` stays the real one.
function toAlertOutput(alert: OverdueAlert): AlertApiType {
  return {
    count: alert.count,
    dueDates: alert.dueDates.slice(0, ALERT_DUE_DATES_MAX),
    routineId: alert.routineId,
    taskId: alert.taskId,
    taskName: alert.taskName,
    userId: alert.userId,
  };
}
function toOverdueItemOutput(
  entry: OverdueEntry,
  ownerUserId: null | string,
  snapshots: StockSnapshots,
  plans: ReadonlyMap<string, ExpensePlanSummaryApiType> = new Map(),
  pointsFamilies: ReadonlySet<string> = new Set(),
  goals: ReadonlyMap<string, RoutineGoalDay> = new Map(),
): OverdueApiType['overdue'][number] {
  const { override, task } = entry;
  const points = pointsOf(task, null, pointsFamilies);

  return {
    dueDate: entry.dueDate,
    expensePlan: plans.get(task.id) ?? null,
    ...goalOf(goals, task, entry.dueDate),
    missedBy: entry.missedBy,
    missedOn: entry.missedOn,
    override: override
      ? {
          changedById: override.changedById,
          previousUserId: override.previousUserId,
          source: override.source,
          userId: override.userId,
        }
      : null,
    ownerUserId,
    ...(points === undefined ? {} : { points }),
    roomId: task.room?.id ?? null,
    routineId: task.routineId,
    state: entry.state === OccurrenceStateValue.MISSED ? entry.state : OccurrenceStateValue.OVERDUE,
    stockItems: toLinkLiteOutput(task.stockLinks, snapshots),
    stockMode: task.stockMode,
    task: {
      assigneeIds: task.assigneeIds,
      assignmentMode: task.assignmentMode,
      frequencyKind: task.frequency.kind,
      name: task.name,
      time: task.time,
      weight: task.weight,
    },
    taskId: task.id,
    turnUserId: entry.turnUserId,
  };
}
function toOverrideOutput(override: RoutineTurnOverride): OverrideApiType {
  return {
    changedAt: override.changedAt.toISOString(),
    changedById: override.changedById,
    dueDate: override.dueDate,
    previousUserId: override.previousUserId,
    reason: override.reason,
    source: override.source,
    taskId: override.taskId,
    userId: override.userId,
  };
}
function toSwapOccurrence(
  ref: SwapTaskRef | undefined,
  taskId: string,
  dueDate: string,
): SwapOccurrenceApiType {
  return {
    dueDate,
    routineId: ref?.routineId ?? '',
    routineName: ref?.routineName ?? '',
    taskId,
    taskName: ref?.taskName ?? '',
    time: ref?.time ?? { kind: RoutineTimeKind.ANY },
    weight: ref?.weight ?? 2,
  };
}
// Spec 173: the API only resolves who the caller is, which owners they read, who is in a family and the icon catalog;
// the rules live in the use cases.
@Injectable()
export class RoutineService {
  constructor(
    private readonly listRoutinesUseCase: ListRoutinesUseCase,
    private readonly getRoutineByIdUseCase: GetRoutineByIdUseCase,
    private readonly createRoutineUseCase: CreateRoutineUseCase,
    private readonly updateRoutineUseCase: UpdateRoutineUseCase,
    private readonly deleteRoutineUseCase: DeleteRoutineUseCase,
    private readonly createRoutineTaskUseCase: CreateRoutineTaskUseCase,
    private readonly updateRoutineTaskUseCase: UpdateRoutineTaskUseCase,
    private readonly deleteRoutineTaskUseCase: DeleteRoutineTaskUseCase,
    private readonly getUserFamilyAccessUseCase: GetUserFamilyAccessUseCase,
    private readonly getFamilyMembersUseCase: GetFamilyMembersUseCase,
    private readonly getCategoryIconsUseCase: GetCategoryIconsUseCase,
    private readonly getRoutineDayUseCase: GetRoutineDayUseCase,
    private readonly getRoutineWeekUseCase: GetRoutineWeekUseCase,
    private readonly getRoutineOverdueUseCase: GetRoutineOverdueUseCase,
    private readonly getRoutineHomeUseCase: GetRoutineHomeUseCase,
    private readonly getRoutineReportUseCase: GetRoutineReportUseCase,
    private readonly getRoutinePersonReportUseCase: GetRoutinePersonReportUseCase,
    private readonly setTaskMarkUseCase: SetTaskMarkUseCase,
    private readonly deleteTaskMarkUseCase: DeleteTaskMarkUseCase,
    private readonly getNotificationPreferencesUseCase: GetNotificationPreferencesUseCase,
    private readonly getRoutineBalanceUseCase: GetRoutineBalanceUseCase,
    private readonly getRoutineMutesUseCase: GetRoutineMutesUseCase,
    private readonly getRoutineNoticesTodayUseCase: GetRoutineNoticesTodayUseCase,
    private readonly getRoutineUpcomingRemindersUseCase: GetRoutineUpcomingRemindersUseCase,
    private readonly setRoutineMuteUseCase: SetRoutineMuteUseCase,
    private readonly findUsersByIdsUseCase: FindUsersByIdsUseCase,
    private readonly acceptSwapRequestUseCase: AcceptSwapRequestUseCase,
    private readonly cancelSwapRequestUseCase: CancelSwapRequestUseCase,
    private readonly createEventNoticesUseCase: CreateEventNoticesUseCase,
    private readonly createSwapRequestUseCase: CreateSwapRequestUseCase,
    private readonly db: Database,
    private readonly findNotificationUsersUseCase: FindNotificationUsersUseCase,
    private readonly getSwapOptionsUseCase: GetSwapOptionsUseCase,
    private readonly getSwapRequestsUseCase: GetSwapRequestsUseCase,
    private readonly getSwapTaskRefsUseCase: GetSwapTaskRefsUseCase,
    private readonly getTaskHistoryUseCase: GetTaskHistoryUseCase,
    private readonly getTaskTurnsUseCase: GetTaskTurnsUseCase,
    private readonly refuseSwapRequestUseCase: RefuseSwapRequestUseCase,
    private readonly setOccurrenceOwnerUseCase: SetOccurrenceOwnerUseCase,
    private readonly skipTaskMarksBatchUseCase: SkipTaskMarksBatchUseCase,
    private readonly stock: RoutineStockService,
    private readonly templateService: RoutineTemplateService,
    private readonly countRoutineRowsUseCase: CountRoutineRowsUseCase,
    private readonly expense: RoutineTaskExpenseService,
    private readonly pointsService: RoutinePointsService,
    private readonly getPointsRequestsToAnswerUseCase: GetPointsRequestsToAnswerUseCase,
    private readonly comments: RoutineCommentService,
    private readonly getGoalDaysUseCase: GetGoalDaysUseCase,
    private readonly getGoalSeriesUseCase: GetGoalSeriesUseCase,
    private readonly setGoalDayGoalUseCase: SetGoalDayGoalUseCase,
  ) {}

  // Spec 176: the weekly load of one family; member names come from the user records (id and name only, never the e-mail).
  async balance(
    userId: string,
    query: { familyId: string; week?: string },
  ): Promise<BalanceApiType> {
    const { accessibleOwners } = await this.access(userId);
    const { minutes, today } = await this.clock(userId);
    const memberIds = await this.memberUserIds(userId, query.familyId);
    const users = await this.findUsersByIdsUseCase.execute({ ids: memberIds });
    const names = new Map(users.map((user) => [user.id, user.name]));

    return this.getRoutineBalanceUseCase.execute({
      accessibleOwners,
      clock: { minutes, today },
      familyId: query.familyId,
      members: memberIds.map((id) => ({ name: names.get(id) ?? '', userId: id })),
      userId,
      week: query.week,
    });
  }

  // Spec 184: `tasks` (and `templateName`, for the history only) creates the routine with its tasks in one transaction; a body
  // without `tasks` is exactly the 173 create.
  async create(userId: string, body: Body): Promise<RoutineCreatedApiType> {
    if (body.tasks !== undefined) {
      return this.templateService.createWithTasks(userId, body);
    }

    const { accessibleOwners, familyNames } = await this.access(userId);
    const routine = await this.createRoutineUseCase.execute({
      ...body,
      accessibleOwners,
      iconCatalog: await this.iconCatalog(body.icon),
      userId,
    } as never);

    return { item: toRoutineOutput(routine, familyNames) };
  }

  async createTask(userId: string, routineId: string, body: Body): Promise<TaskItemApiType> {
    const { accessibleOwners } = await this.access(userId);
    const { minutes, today } = await this.clock(userId);
    const { plan, rest } = splitExpensePlan(body);
    const stockFacts = await this.stock.facts(rest, accessibleOwners);

    return this.db.runInTransaction(async () => {
      const task = await this.createRoutineTaskUseCase.execute({
        ...rest,
        accessibleOwners,
        clock: { minutes, today },
        loadMemberIds: async (familyId: string) => this.memberUserIds(userId, familyId),
        routineId,
        stockFacts,
        userId,
      } as never);

      await this.stock.syncDemands(task.stockLinks.length > 0 ? [task.id] : [], today);

      // Spec 188: the plan is written in the transaction of the task; a refusal rolls the task back.
      if (plan) {
        await this.expense.applyPlan({
          accessibleOwners,
          clock: { minutes, today },
          plan,
          taskId: task.id,
        });
      }

      const snapshots = await this.stock.snapshots([task], accessibleOwners);
      const plans = plan ? await this.expense.plansForTasks([task.id]) : new Map();

      return {
        item: toTaskOutput(
          task,
          toLinksOutput(task.stockLinks, snapshots),
          plans.get(task.id) ?? null,
        ),
      };
    });
  }

  async delete(userId: string, id: string): Promise<void> {
    const { accessibleOwners } = await this.access(userId);
    const { today } = await this.clock(userId);

    await this.db.runInTransaction(async () => {
      // Spec 188: the series its tasks drive are released first (ended, real rows stay linked), so the delete never meets the CHECK.
      await this.expense.endForRoutine(id, 'PLAN_REMOVED', true);

      const { taskIds } = await this.deleteRoutineUseCase.execute({ accessibleOwners, id });

      await this.stock.syncDemands(taskIds, today);
    });
  }

  // Spec 186 FR 14: undoing a mark gives back what it took out, in the same transaction (still `204`).
  // Spec 191 FR 13: deleting a SKIPPED mark of a goal task re-applies FR 11 in the same transaction (a total at the goal is DONE again).
  async deleteMark(userId: string, taskId: string, dueDate: string): Promise<void> {
    const { accessibleOwners } = await this.access(userId);
    const { minutes, today } = await this.clock(userId);
    const context = { accessibleOwners, clock: { minutes, today }, userId };

    await this.db.runInTransaction(async () => {
      const deleted = await this.undoMarkIn(context, taskId, dueDate);

      if (deleted.hadGoal && deleted.deletedStatus === RoutineMarkStatus.SKIPPED) {
        const days = await this.getGoalDaysUseCase.execute({ pairs: [{ dueDate, taskId }] });
        const day = days.get(goalDayKey(taskId, dueDate));

        if (day && day.totalCents >= day.goalCents) {
          await this.applyMarkIn(context, taskId, dueDate, { source: 'GOAL', status: 'DONE' });
        }
      }
    });
  }

  async deleteTask(userId: string, taskId: string): Promise<void> {
    const { accessibleOwners } = await this.access(userId);
    const { today } = await this.clock(userId);

    await this.db.runInTransaction(async () => {
      // Spec 188: the series the task drives is released first (ended, real rows stay linked).
      await this.expense.endForTask([taskId], 'PLAN_REMOVED', true);

      const { taskIds } = await this.deleteRoutineTaskUseCase.execute({ accessibleOwners, taskId });

      await this.stock.syncDemands(taskIds, today);
    });
  }

  // Spec 174 FR 6-8: the day of the user (today by default) in their time zone.
  async day(userId: string, query: { date?: string; ownerId?: string }): Promise<DayApiType> {
    const { accessibleOwners, familyNames } = await this.access(userId);
    const { timeZone, ...clock } = await this.clock(userId);
    const day = await this.getRoutineDayUseCase.execute({
      ...query,
      accessibleOwners,
      clock,
      loadMemberIds: async (familyId: string) => this.memberUserIds(userId, familyId),
      userId,
    });
    const snapshots = await this.stock.snapshots(
      [...day.items, ...day.previous, ...day.upcoming, ...day.weekGoals].map((item) => item.task),
      accessibleOwners,
    );
    // Spec 188 FR 13: the planned value of every task on screen in ONE read (none without tasks).
    const plans = await this.planSummaries(
      [...day.items, ...day.previous, ...day.upcoming, ...day.weekGoals].map(
        (item) => item.task.id,
      ),
    );
    // Spec 189 FR 9, 22: ONE read for the families with points on and the requests the viewer can answer (none without a family).
    const points = await this.pointsContext(userId, accessibleOwners, clock.today);
    // Spec 190 FR 13: ONE grouped statement for every occurrence on screen.
    const counts = await this.comments.occurrenceCounts(
      userId,
      [...day.items, ...day.previous, ...day.upcoming, ...day.weekGoals].map((item) => ({
        dueDate: item.dueDate,
        personal: item.task.routine.ownerType === OwnerType.USER,
        taskId: item.task.id,
      })),
    );
    // Spec 191 FR 16: ONE grouped statement for the goal days of the goal tasks on screen (none without goal tasks).
    const goals = await this.goalDaysOf(
      [...day.items, ...day.previous, ...day.upcoming, ...day.weekGoals].map((item) => ({
        dueDate: item.dueDate,
        task: item.task,
      })),
    );
    const routines: DayApiType['routines'] = {};

    for (const [id, routine] of day.routines) {
      routines[id] = {
        color: routine.color,
        icon: routine.icon,
        name: routine.name,
        owner: {
          id: routine.ownerId,
          name:
            routine.ownerType === OwnerType.FAMILY ? (familyNames.get(routine.ownerId) ?? '') : '',
          type: routine.ownerType,
        },
        readOnly: routine.readOnly,
      };
    }

    return {
      date: day.date,
      items: day.items.map((item) => ({
        ...toOccurrenceOutput(
          item,
          day.nobodyLeft,
          undefined,
          snapshots,
          plans,
          points.enabled,
          goals,
        ),
        ...commentsOf(counts, item.task.id, item.dueDate),
      })),
      previous: day.previous.map((item) => ({
        ...toOccurrenceOutput(
          item,
          day.nobodyLeft,
          undefined,
          snapshots,
          plans,
          points.enabled,
          goals,
        ),
        ...commentsOf(counts, item.task.id, item.dueDate),
      })),
      previousTotal: day.previousTotal,
      rooms: roomsInUse([...day.items, ...day.previous, ...day.upcoming, ...day.weekGoals]),
      routines,
      summary: {
        ...day.summary,
        incomingRequests: day.incomingRequests,
        ...(points.enabled.size === 0
          ? {}
          : { pointsRequestsToAnswer: points.context.requestsToAnswer }),
      },
      timeZone,
      today: clock.today,
      upcoming: day.upcoming.map((item) => ({
        ...toOccurrenceOutput(
          item,
          day.nobodyLeft,
          undefined,
          snapshots,
          plans,
          points.enabled,
          goals,
        ),
        ...commentsOf(counts, item.task.id, item.dueDate),
      })),
      weekGoals: day.weekGoals.map((item) => ({
        ...toOccurrenceOutput(
          item,
          day.nobodyLeft,
          undefined,
          snapshots,
          plans,
          points.enabled,
          goals,
        ),
        ...commentsOf(counts, item.task.id, item.dueDate),
      })),
    };
  }

  async get(userId: string, id: string): Promise<RoutineDetailApiType> {
    const { accessibleOwners, familyNames } = await this.access(userId);
    // Spec 182: the streak and the 30 day rate chips need the viewer's today (one more read: the time zone).
    const { timeZone, ...clock } = await this.clock(userId);
    const detail = await this.getRoutineByIdUseCase.execute({
      accessibleOwners,
      clock,
      id,
      timeZone,
    });
    // Spec 180 decision 10: the header bell shows whether the viewer muted the routine (one more read).
    const mutes = await this.getRoutineMutesUseCase.execute({ routineIds: [id] });
    const snapshots = await this.stock.snapshots(detail.tasks, accessibleOwners);
    // Spec 188: the full plan of each task (the task form edits it), one read.
    const plans = await this.expense.plansForTasks(detail.tasks.map((task) => task.id));
    // Spec 187: ONE grouped statement gives the routine count and the count of each task (the delete confirmations).
    const linked = await this.countRoutineRowsUseCase.execute({ routineId: id });
    // Spec 190 FR 22: ONE grouped statement gives the comments of the routine and of each task.
    const commentTotals = (await this.comments.routineTotals([id])).get(id);

    return {
      archivedTasks: detail.archivedTasks.map((task) => ({
        archivedAt: task.archivedAt.toISOString(),
        history: task.history ? { rate30: task.history.rate30, streak: task.history.streak } : null,
        id: task.id,
        name: task.name,
      })),
      item: {
        ...toRoutineOutput(detail.item, familyNames),
        commentCount: commentTotals?.routine ?? 0,
        linkedExpenseCount: linked.total,
        markCount: detail.item.markCount,
      },
      muted: mutes.has(muteKey(id, userId)),
      tasks: detail.tasks.map((task) => ({
        ...toTaskOutput(
          task,
          toLinksOutput(task.stockLinks, snapshots),
          plans.get(task.id) ?? null,
        ),
        commentCount: commentTotals?.tasks.get(task.id) ?? 0,
        history: task.history,
        linkedExpenseCount: linked.byTask[task.id] ?? 0,
        markCount: task.markCount,
      })),
    };
  }

  // Spec 181: the Home card in ONE read. No names are resolved: the rows carry ids, task names and routine refs only.
  async home(userId: string, query: { ownerIds?: string[] }): Promise<HomeApiType> {
    const { accessibleOwners } = await this.access(userId);
    const { timeZone, ...clock } = await this.clock(userId);
    const data = await this.getRoutineHomeUseCase.execute({
      accessibleOwners,
      clock,
      ownerIds: query.ownerIds,
      userId,
    });
    const snapshots = await this.stock.snapshots(
      data.pending.map((item) => item.task),
      accessibleOwners,
    );
    const plans = await this.planSummaries(data.pending.map((item) => item.task.id));
    const points = await this.pointsContext(userId, accessibleOwners, data.today);
    const goals = await this.goalDaysOf(
      data.pending.map((item) => ({ dueDate: data.today, task: item.task })),
    );
    const routines: HomeApiType['routines'] = {};

    for (const item of [...data.pending, ...data.weekGoals]) {
      const { color, icon, name } = item.task.routine;

      routines[item.task.routineId] = { color, icon, name };
    }

    return {
      hasRoutines: data.hasRoutines,
      pending: data.pending.map((item) => {
        const time = item.task.time;
        const itemPoints = pointsOf(item.task, null, points.enabled);

        return {
          anyMember: item.task.routine.ownerType === OwnerType.FAMILY && item.ownerUserId === null,
          dayPeriod: time.kind === RoutineTimeKind.PERIOD ? time.period : null,
          dueDate: data.today,
          expensePlan: plans.get(item.task.id) ?? null,
          ...goalOf(goals, item.task, data.today),
          name: item.task.name,
          ownerUserId: item.ownerUserId,
          ...(itemPoints === undefined ? {} : { points: itemPoints }),
          roomId: item.task.room?.id ?? null,
          routineId: item.task.routineId,
          state: item.state === OccurrenceStateValue.OVERDUE ? 'OVERDUE' : 'PENDING',
          stockItems: toHomeLinks(item.task.stockLinks, snapshots),
          stockMode: item.task.stockMode,
          taskId: item.task.id,
          timeKind: time.kind,
          timeOfDay: time.kind === RoutineTimeKind.EXACT ? time.time : null,
        };
      }),
      pendingTotal: data.pendingTotal,
      // Spec 189 FR 24: absent when no readable family has points on.
      ...(points.enabled.size === 0
        ? {}
        : {
            points: {
              families: points.context.families,
              requestsToAnswer: points.context.requestsToAnswer,
            },
          }),
      rooms: roomsInUse([...data.pending, ...data.weekGoals]),
      routines,
      summary: data.summary,
      timeZone,
      today: data.today,
      weekGoals: data.weekGoals.map((item) => ({
        done: item.week?.done ?? 0,
        name: item.task.name,
        routineId: item.task.routineId,
        target: item.week?.target ?? 0,
        taskId: item.task.id,
      })),
      weekGoalsTotal: data.weekGoalsTotal,
    };
  }

  // Spec 180 FR 18: the modal "Routine notices": the mute, the routine types the user left on, their quiet hours and the next
  // timed reminders of the routine for them. Names of a taker come from the user records (id and name only, never the e-mail).
  async notices(userId: string, routineId: string): Promise<RoutineNoticesApiType> {
    return this.noticesPayload(userId, routineId, await this.access(userId));
  }

  // Spec 180 FR 24: the pushes of today's routines the user would receive, in their language (the three types assumed on).
  async noticesToday(userId: string): Promise<RoutineNoticesTodayApiType> {
    const { accessibleOwners } = await this.access(userId);
    const { disabledFamilyIds, preferences } = await this.getNotificationPreferencesUseCase.execute(
      {
        userId,
      },
    );
    const items = await this.getRoutineNoticesTodayUseCase.execute({
      accessibleOwners: accessibleOwners.filter(
        (access) => access.owner === OwnerType.USER || !disabledFamilyIds.includes(access.ownerId),
      ),
      now: new Date(),
      quiet: { endMinute: preferences.quietEndMinute, startMinute: preferences.quietStartMinute },
      summaryMinute: preferences.summaryMinute,
      timeZone: resolveTimeZone(preferences.timeZone),
      toInstant: localToInstant,
      userId,
    });

    return {
      items: items.map((item) => ({
        count: item.count,
        kind: item.kind,
        time: timeOfMinute(item.minute),
        title: previewTitle(item, preferences.locale),
        type: item.type,
      })),
    };
  }

  // Spec 180 FR 17: idempotent; answers the same payload as the GET, so the modal needs no second request.
  async list(
    userId: string,
    query: { archived: boolean; cursor?: string; ownerId?: string },
  ): Promise<RoutinesApiType> {
    const { accessibleOwners, familyNames } = await this.access(userId);
    const page = await this.listRoutinesUseCase.execute({ ...query, accessibleOwners });

    return {
      counts: page.counts,
      items: page.items.map((routine) => toRoutineOutput(routine, familyNames)),
      nextCursor: page.nextCursor,
    };
  }

  async setNotices(
    userId: string,
    routineId: string,
    body: { muted: boolean },
  ): Promise<RoutineNoticesApiType> {
    const access = await this.access(userId);

    await this.setRoutineMuteUseCase.execute({
      accessibleOwners: access.accessibleOwners,
      muted: body.muted,
      routineId,
      userId,
    });

    return this.noticesPayload(userId, routineId, access);
  }

  // Spec 178: the Monday-Sunday grid (person x day) in ONE read. Names come from the user records (id and name only, never the
  // e-mail), a person whose account is gone has no row, and an item held by one falls to "No fixed owner".
  async week(userId: string, query: { ownerId?: string; week?: string }): Promise<WeekApiType> {
    const { accessibleOwners, familyNames } = await this.access(userId);
    const { timeZone, ...clock } = await this.clock(userId);
    const selected =
      query.ownerId === undefined
        ? accessibleOwners
        : accessibleOwners.filter((access) => access.ownerId === query.ownerId);
    const familyIds = [
      ...new Set(
        selected.filter((access) => access.owner === OwnerType.FAMILY).map((a) => a.ownerId),
      ),
    ];
    const memberIdsByFamily = new Map(
      await Promise.all(
        familyIds.map(
          async (familyId) => [familyId, await this.memberUserIds(userId, familyId)] as const,
        ),
      ),
    );
    const week = await this.getRoutineWeekUseCase.execute({
      ...query,
      accessibleOwners,
      clock,
      memberIdsByFamily,
      userId,
    });
    const names = await this.userNames([userId, ...week.people.map((person) => person.userId)]);
    const people = orderPeople(
      week.people.filter((person) => person.userId === userId || names.has(person.userId)),
      names,
    );
    const known = new Set(people.map((person) => person.userId));
    const snapshots = await this.stock.snapshots(
      week.items.map((item) => item.task),
      accessibleOwners,
    );
    const plans = await this.planSummaries(week.items.map((item) => item.task.id));
    const points = await this.pointsContext(userId, accessibleOwners, clock.today);
    const counts = await this.comments.occurrenceCounts(
      userId,
      week.items.map((item) => ({
        dueDate: item.dueDate,
        personal: item.task.routine.ownerType === OwnerType.USER,
        taskId: item.task.id,
      })),
    );
    const goals = await this.goalDaysOf(
      week.items.map((item) => ({ dueDate: item.dueDate, task: item.task })),
    );
    const routines: WeekApiType['routines'] = {};

    for (const [id, routine] of week.routines) {
      routines[id] = {
        color: routine.color,
        icon: routine.icon,
        name: routine.name,
        owner: {
          id: routine.ownerId,
          name:
            routine.ownerType === OwnerType.FAMILY ? (familyNames.get(routine.ownerId) ?? '') : '',
          type: routine.ownerType,
        },
        readOnly: routine.readOnly,
      };
    }

    return {
      alerts: week.alerts.map(toAlertOutput),
      days: week.days,
      items: week.items.map((item) => ({
        ...toOccurrenceOutput(item, undefined, undefined, snapshots, plans, points.enabled, goals),
        ...commentsOf(counts, item.task.id, item.dueDate),
        rowUserId: item.rowUserId !== null && known.has(item.rowUserId) ? item.rowUserId : null,
      })),
      people: people.map((person) => ({
        kind: person.kind,
        name: names.get(person.userId) ?? '',
        userId: person.userId,
      })),
      rooms: roomsInUse(week.items),
      routines,
      showUnassigned: week.showUnassigned,
      timeZone,
      today: week.today,
      week: week.week,
      weekGoals: week.goals.map((goal) => ({
        done: goal.done,
        missed: goal.missed,
        routineId: goal.task.routineId,
        rowUserId: goal.rowUserId !== null && known.has(goal.rowUserId) ? goal.rowUserId : null,
        target: goal.target,
        task: { frequencyKind: RoutineFrequencyKind.TIMES_PER_WEEK, name: goal.task.name },
        taskId: goal.task.id,
      })),
    };
  }

  // Spec 183: the summary report of a week or a month. The members of every family in scope and the names (id and name only, never
  // the e-mail) are read here; the numbers come from the pure services behind the use case.
  async report(
    userId: string,
    query: { ownerId?: string; period?: ReportKind; start?: string },
  ): Promise<ReportApiType> {
    const { accessibleOwners, familyNames } = await this.access(userId);
    const { timeZone, ...clock } = await this.clock(userId);
    const { memberIdsByFamily, names } = await this.reportPeople(
      userId,
      accessibleOwners,
      query.ownerId ?? 'ALL',
    );
    const data = await this.getRoutineReportUseCase.execute({
      accessibleOwners,
      clock,
      kind: query.period ?? ReportKind.WEEK,
      memberIdsByFamily,
      names,
      ownerId: query.ownerId ?? 'ALL',
      start: query.start,
      timeZone,
      userId,
    });
    const { period } = data;

    return {
      fairShare: data.fairShare,
      hasRoutines: data.hasRoutines,
      highlights: data.highlights,
      overview: data.overview,
      owners: data.owners.map((owner) => ({
        id: owner.ownerId,
        name: owner.owner === OwnerType.FAMILY ? (familyNames.get(owner.ownerId) ?? '') : null,
        type: owner.owner,
      })),
      people: data.people,
      period: {
        countUntil: period.countUntil,
        current: period.current,
        end: period.end,
        kind: period.kind,
        range: period.range,
        start: period.start,
      },
      previous: period.previous,
      routines: data.routines,
      series: data.series,
      timeZone,
      today: data.today,
      unowned: data.unowned,
    };
  }

  // Spec 183: what one person did in the period. `userKey` is a user id or the `formerKey` of a former member card.
  async personReport(
    userId: string,
    userKey: string,
    query: { filter?: ReportFilter; ownerId?: string; period?: ReportKind; start?: string },
  ): Promise<PersonReportApiType> {
    const { accessibleOwners } = await this.access(userId);
    const { timeZone, ...clock } = await this.clock(userId);
    const { memberIdsByFamily, names } = await this.reportPeople(
      userId,
      accessibleOwners,
      query.ownerId ?? 'ALL',
    );
    const data = await this.getRoutinePersonReportUseCase.execute({
      accessibleOwners,
      clock,
      filter: query.filter ?? ReportFilter.ALL,
      kind: query.period ?? ReportKind.WEEK,
      memberIdsByFamily,
      names,
      ownerId: query.ownerId ?? 'ALL',
      start: query.start,
      timeZone,
      userId,
      userKey,
    });
    const { period } = data;

    return {
      counts: data.counts,
      items: data.items,
      people: Object.fromEntries(data.people),
      period: {
        countUntil: period.countUntil,
        current: period.current,
        end: period.end,
        kind: period.kind,
        start: period.start,
      },
      person: data.person,
      timeZone,
      today: data.today,
      truncated: data.truncated,
    };
  }

  // Spec 179: everything overdue and missed the viewer can read, grouped by person, in ONE read. Names come from the user
  // records (id and name only, never the e-mail); a person whose account is gone falls to "No fixed owner".
  async overdue(userId: string, query: { ownerId?: string }): Promise<OverdueApiType> {
    const { accessibleOwners, familyNames } = await this.access(userId);
    const { timeZone, ...clock } = await this.clock(userId);
    const selected =
      query.ownerId === undefined
        ? accessibleOwners
        : accessibleOwners.filter((access) => access.ownerId === query.ownerId);
    const familyIds = [
      ...new Set(
        selected.filter((access) => access.owner === OwnerType.FAMILY).map((a) => a.ownerId),
      ),
    ];
    const memberIdsByFamily = new Map(
      await Promise.all(
        familyIds.map(
          async (familyId) => [familyId, await this.memberUserIds(userId, familyId)] as const,
        ),
      ),
    );
    const data = await this.getRoutineOverdueUseCase.execute({
      ...query,
      accessibleOwners,
      clock,
      memberIdsByFamily,
      userId,
    });
    const listed = [...data.overdue, ...data.missed];
    const names = await this.userNames([
      userId,
      ...listed.flatMap((entry) => (entry.groupUserId === null ? [] : [entry.groupUserId])),
      ...data.alerts.map((alert) => alert.userId),
    ]);
    function owner(entry: OverdueEntry): null | string {
      const id = entry.groupUserId;

      return id !== null && (id === userId || names.has(id)) ? id : null;
    }
    const ids = new Set<string>(
      [...listed.map(owner), ...data.alerts.map((alert) => alert.userId)].filter(
        (id): id is string => id !== null && id !== userId,
      ),
    );
    const people = orderPeople(
      [
        { kind: RoutineWeekPersonKind.VIEWER, userId },
        ...[...ids]
          .filter((id) => names.has(id))
          .map((id) => ({
            kind: RoutineWeekPersonKind.MEMBER,
            userId: id,
          })),
      ],
      names,
    );
    const byUser: Record<string, number> = {};
    let unassigned = 0;

    for (const entry of data.overdue) {
      const id = owner(entry);

      if (id === null) {
        unassigned += 1;
      } else if (entry.task.routine.ownerType === OwnerType.FAMILY) {
        byUser[id] = (byUser[id] ?? 0) + 1;
      }
    }

    const snapshots = await this.stock.snapshots(
      listed.map((entry) => entry.task),
      accessibleOwners,
    );
    const plans = await this.planSummaries(listed.map((entry) => entry.task.id));
    const points = await this.pointsContext(userId, accessibleOwners, clock.today);
    const counts = await this.comments.occurrenceCounts(
      userId,
      listed.map((entry) => ({
        dueDate: entry.dueDate,
        personal: entry.task.routine.ownerType === OwnerType.USER,
        taskId: entry.task.id,
      })),
    );
    const goals = await this.goalDaysOf(
      listed.map((entry) => ({ dueDate: entry.dueDate, task: entry.task })),
    );
    const routines: OverdueApiType['routines'] = {};

    for (const [id, routine] of data.routines) {
      routines[id] = {
        color: routine.color,
        icon: routine.icon,
        name: routine.name,
        owner: {
          id: routine.ownerId,
          name:
            routine.ownerType === OwnerType.FAMILY ? (familyNames.get(routine.ownerId) ?? '') : '',
          type: routine.ownerType,
        },
        readOnly: routine.readOnly,
      };
    }

    return {
      alerts: data.alerts.map(toAlertOutput),
      counts: { ...data.counts, byUser, unassigned },
      markWindowStart: data.markWindowStart,
      missed: data.missed.map((entry) => ({
        ...toOverdueItemOutput(entry, owner(entry), snapshots, plans, points.enabled, goals),
        ...commentsOf(counts, entry.task.id, entry.dueDate),
      })),
      overdue: data.overdue.map((entry) => ({
        ...toOverdueItemOutput(entry, owner(entry), snapshots, plans, points.enabled, goals),
        ...commentsOf(counts, entry.task.id, entry.dueDate),
      })),
      people: people.map((person) => ({
        kind: person.kind as RoutineWeekPersonKind.MEMBER | RoutineWeekPersonKind.VIEWER,
        name: names.get(person.userId) ?? '',
        userId: person.userId,
      })),
      rooms: roomsInUse(listed),
      routines,
      timeZone,
      today: data.today,
    };
  }

  // Spec 177 FR 12: accepting writes the override(s) and tells the requester (and, for an open request, the others), in ONE transaction.
  async acceptSwapRequest(
    userId: string,
    id: string,
  ): Promise<{ item: SwapRequestApiType; overrides: OverrideApiType[] }> {
    const { accessibleOwners } = await this.access(userId);
    const { minutes, today } = await this.clock(userId);
    const now = new Date();

    return this.db.runInTransaction(async () => {
      const result = await this.acceptSwapRequestUseCase.execute({
        accessibleOwners,
        clock: { minutes, today },
        id,
        loadMemberIds: async (familyId: string) => this.memberUserIds(userId, familyId),
        now,
        userId,
      });
      const { item } = result;
      const views = await this.swapViews([item], now);
      const view = views.get(item.id) as SwapRequestApiType;
      const requester = item.requesterId;
      const recipients =
        item.targetUserId === null
          ? result.memberIds.filter((member) => member !== userId && member !== requester)
          : [];

      await this.notify(
        [
          ...(requester === null ? [] : [{ event: 'ACCEPTED' as const, userId: requester }]),
          ...recipients.map((recipient) => ({ event: 'TAKEN' as const, userId: recipient })),
        ].map((target) => ({
          actorName: view.resolvedBy?.name ?? '',
          dueDate: item.dueDate,
          event: target.event,
          familyId: item.familyId,
          occurrence: view.occurrence,
          recipientId: target.userId,
          requestId: item.id,
          sourceId: `${item.id}:${target.event}`,
          swapKind: item.kind,
        })),
        now,
      );

      return { item: view, overrides: result.overrides.map(toOverrideOutput) };
    });
  }

  async cancelSwapRequest(userId: string, id: string): Promise<{ item: SwapRequestApiType }> {
    const { accessibleOwners } = await this.access(userId);
    const { minutes, today } = await this.clock(userId);
    const now = new Date();
    const item = await this.cancelSwapRequestUseCase.execute({
      accessibleOwners,
      clock: { minutes, today },
      id,
      loadMemberIds: async (familyId: string) => this.memberUserIds(userId, familyId),
      now,
      userId,
    });

    return { item: (await this.swapViews([item], now)).get(item.id) as SwapRequestApiType };
  }

  // Spec 177 FR 2, 7-10, 19: creates the request and tells the target (or every eligible member), in ONE transaction.
  async createSwapRequest(
    userId: string,
    body: {
      dueDate: string;
      kind: RoutineSwapKind;
      message?: null | string;
      swapDueDate?: null | string;
      swapTaskId?: null | string;
      targetUserId?: null | string;
      taskId: string;
    },
  ): Promise<{ item: SwapRequestApiType }> {
    const { accessibleOwners } = await this.access(userId);
    const { minutes, timeZone, today } = await this.clock(userId);
    const now = new Date();

    return this.db.runInTransaction(async () => {
      const item = await this.createSwapRequestUseCase.execute({
        ...body,
        accessibleOwners,
        clock: { minutes, today },
        loadMemberIds: async (familyId: string) => this.memberUserIds(userId, familyId),
        now,
        timeZone,
        userId,
      });
      const view = (await this.swapViews([item], now)).get(item.id) as SwapRequestApiType;
      const members = await this.memberUserIds(userId, item.familyId);
      const recipients = eligibleRecipients({
        memberIds: members,
        requesterId: userId,
        targetUserId: item.targetUserId,
      });

      await this.notify(
        recipients.map((recipientId) => ({
          actorName: view.requester?.name ?? '',
          dueDate: item.dueDate,
          event: 'REQUEST' as const,
          familyId: item.familyId,
          occurrence: view.occurrence,
          recipientId,
          requestId: item.id,
          sourceId: `${item.id}:REQUEST`,
          swapKind: item.kind,
          swapOccurrence: view.swapOccurrence ?? undefined,
        })),
        now,
      );

      return { item: view };
    });
  }

  async refuseSwapRequest(userId: string, id: string): Promise<{ item: SwapRequestApiType }> {
    const { accessibleOwners } = await this.access(userId);
    const { minutes, today } = await this.clock(userId);
    const now = new Date();

    return this.db.runInTransaction(async () => {
      const result = await this.refuseSwapRequestUseCase.execute({
        accessibleOwners,
        clock: { minutes, today },
        id,
        loadMemberIds: async (familyId: string) => this.memberUserIds(userId, familyId),
        now,
        userId,
      });
      const view = (
        await this.swapViews([result.item], now, result.nobodyLeft ? [result.item.id] : [])
      ).get(result.item.id) as SwapRequestApiType;

      // An open request that is only hidden for the member tells nobody.
      if (!result.dismissedOnly && result.item.requesterId !== null) {
        await this.notify(
          [
            {
              actorName: view.resolvedBy?.name ?? '',
              dueDate: result.item.dueDate,
              event: 'REFUSED' as const,
              familyId: result.item.familyId,
              occurrence: view.occurrence,
              recipientId: result.item.requesterId,
              requestId: result.item.id,
              sourceId: `${result.item.id}:REFUSED`,
              swapKind: result.item.kind,
            },
          ],
          now,
        );
      }

      return { item: view };
    });
  }

  // Spec 177 FR 15, 19: the direct change of one occurrence tells the previous and the new owner (never the author).
  async setOwner(
    userId: string,
    taskId: string,
    dueDate: string,
    body: { reason?: null | string; userId: string },
  ): Promise<{ override: null | OverrideApiType }> {
    const { accessibleOwners } = await this.access(userId);
    const { minutes, today } = await this.clock(userId);
    const now = new Date();

    return this.db.runInTransaction(async () => {
      const result = await this.setOccurrenceOwnerUseCase.execute({
        accessibleOwners,
        clock: { minutes, today },
        dueDate,
        loadMemberIds: async (familyId: string) => this.memberUserIds(userId, familyId),
        now,
        ownerUserId: body.userId,
        reason: body.reason,
        taskId,
        userId,
      });

      if (result.changed) {
        const refs = await this.getSwapTaskRefsUseCase.execute({ taskIds: [taskId] });
        const recipients = [
          ...new Set(
            [result.previousUserId, body.userId].filter(
              (id): id is string => id !== null && id !== userId,
            ),
          ),
        ];

        await this.notify(
          recipients.map((recipientId) => ({
            actorName: '',
            dueDate,
            event: 'CHANGED' as const,
            familyId: result.familyId,
            occurrence: toSwapOccurrence(refs.get(taskId), taskId, dueDate),
            ownerId: body.userId,
            recipientId,
            sourceId: `${taskId}:${now.getTime()}`,
          })),
          now,
          userId,
        );
      }

      return { override: result.override ? toOverrideOutput(result.override) : null };
    });
  }

  async swapOptions(
    userId: string,
    query: { familyId: string; userId: string },
  ): Promise<{ items: SwapOccurrenceApiType[] }> {
    const { accessibleOwners } = await this.access(userId);
    const { minutes, today } = await this.clock(userId);
    const options = await this.getSwapOptionsUseCase.execute({
      accessibleOwners,
      clock: { minutes, today },
      familyId: query.familyId,
      loadMemberIds: async (familyId: string) => this.memberUserIds(userId, familyId),
      targetUserId: query.userId,
      userId,
    });

    return { items: options };
  }

  async swapRequests(
    userId: string,
    query: { familyId?: string },
  ): Promise<{ incoming: SwapRequestApiType[]; outgoing: SwapRequestApiType[] }> {
    const { accessibleOwners } = await this.access(userId);
    const now = new Date();
    const result = await this.getSwapRequestsUseCase.execute({
      accessibleOwners,
      familyId: query.familyId,
      loadMemberIds: async (familyId: string) => this.memberUserIds(userId, familyId),
      now,
      userId,
    });
    const views = await this.swapViews([...result.incoming, ...result.outgoing], now, [
      ...result.nobodyLeft,
    ]);

    return {
      incoming: result.incoming.map((request) => views.get(request.id) as SwapRequestApiType),
      outgoing: result.outgoing.map((request) => views.get(request.id) as SwapRequestApiType),
    };
  }

  // Spec 177 decision 3: the owner, override and request of each due date of one task.
  async setMark(
    userId: string,
    taskId: string,
    dueDate: string,
    body: Body,
  ): Promise<MarkItemApiType> {
    // Spec 191: `source` is internal (the goal use cases set it); a client that sends it is refused, never obeyed.
    if ('source' in body) {
      throw new BadRequestException('source is not accepted');
    }

    const { accessibleOwners } = await this.access(userId);
    const { minutes, today } = await this.clock(userId);

    // Spec 186: the mark, what it takes out of the stock and what it gives back commit or roll back together.
    // Spec 188: and so does the expense a DONE mark makes of the open occurrence (or gives back).
    return this.db.runInTransaction(async () =>
      this.applyMarkIn(
        { accessibleOwners, clock: { minutes, today }, userId },
        taskId,
        dueDate,
        body,
      ),
    );
  }

  // Spec 191: the mark path of the goal use cases and of `setMark`, in the transaction of the caller (stock 186, expense 188,
  // comment 190 and points 189 as for any mark).
  async applyMarkIn(
    context: MarkContext,
    taskId: string,
    dueDate: string,
    body: Body,
  ): Promise<MarkItemApiType> {
    const { accessibleOwners, clock, userId } = context;
    const { today } = clock;
    const before = await this.expense.beforeMark({
      accessibleOwners,
      clock,
      taskId,
    });
    const occurrence = await this.setTaskMarkUseCase.execute({
      ...body,
      accessibleOwners,
      clock,
      dueDate,
      loadMemberIds: async (familyId: string) => this.memberUserIds(userId, familyId),
      loadNames: this.comments.loadNames,
      taskId,
      userId,
    } as never);
    // Spec 190 FR 10, 17: the comment of the mark tells the mentioned members and the occurrence owner, in this transaction.
    if (occurrence.comment) {
      await this.comments.notifyMarkComment({
        actorId: userId,
        comment: occurrence.comment,
        occurrenceOwnerId: occurrence.mark?.turnUserId ?? occurrence.ownerUserId,
        routine: occurrence.task.routine
          ? { owner: occurrence.task.routine.ownerType, ownerId: occurrence.task.routine.ownerId }
          : { owner: OwnerType.USER, ownerId: userId },
        taskName: occurrence.task.name,
      });
    }

    // Spec 189 FR 19: the write that crossed the goal tells every member, once, in this transaction.
    if (occurrence.goalReached) {
      await this.pointsService.notifyGoalReached(userId, occurrence.goalReached, new Date());
    }

    const { stock } = occurrence;
    const applied = await this.stock.applyMark({
      accessibleOwners,
      markId: occurrence.mark?.id ?? markId(taskId, dueDate),
      stock,
      taskId,
      today,
      userId,
    });
    const { expense } = await this.expense.applyMark({
      accessibleOwners,
      active: before.active,
      clock,
      dueDate,
      mark: occurrence.mark,
      openDate: before.openDate,
      previous: occurrence.previousMark,
      taskId,
    });
    // A task without links makes no stock read.
    const snapshots = await this.stock.snapshots(
      occurrence.task.stockLinks.length > 0 ? [occurrence.task] : [],
      accessibleOwners,
    );
    const plans = before.active ? await this.planSummaries([taskId]) : undefined;
    // Spec 191: a goal task answers with the goal of the day (one read, only for a goal task).
    const goals = await this.goalDaysOf([{ dueDate, task: occurrence.task }]);

    return {
      ...(occurrence.comment
        ? { comment: await this.comments.output(occurrence.comment, userId) }
        : {}),
      consumption: toConsumptionOutput({
        links: stock.links,
        results: applied.results,
        skipped: stock.skipped,
        snapshots,
      }),
      ...(expense ? { expense } : {}),
      // The stored points of the mark (a family task; absent when none).
      item: toOccurrenceOutput(
        occurrence,
        undefined,
        undefined,
        snapshots,
        plans,
        new Set([occurrence.task.routine.ownerId]),
        goals,
      ),
      ...(occurrence.nextDueDate === undefined ? {} : { nextDueDate: occurrence.nextDueDate }),
      ...(applied.restored === null ? {} : { restored: toRestoredOutput(applied.restored) }),
    };
  }

  // Spec 186 FR 14 and spec 188 FR 10, shared with the goal use cases: the mark goes, the stock it took comes back and the expense row
  // it made goes too. In the transaction of the caller. Returns what the deleted mark was.
  async undoMarkIn(
    context: MarkContext,
    taskId: string,
    dueDate: string,
    source?: 'GOAL',
  ): Promise<{ deletedStatus: null | RoutineMarkStatus; hadGoal: boolean }> {
    const { accessibleOwners, clock } = context;
    const { deletedStatus, expenseRowId, hadGoal, revertGestureId } =
      await this.deleteTaskMarkUseCase.execute({
        accessibleOwners,
        dueDate,
        ...(source === undefined ? {} : { source }),
        taskId,
      });

    if (revertGestureId !== null) {
      await this.stock.revert(revertGestureId, accessibleOwners);
    }

    // Spec 188 FR 10: the row this mark created goes with it (409 EXPENSE_ROW_PAID rolls the whole undo back).
    await this.expense.applyUndo({ accessibleOwners, clock, expenseRowId, taskId });

    return { deletedStatus, hadGoal };
  }

  // Spec 179: skip several open dates of one task, all or nothing; the answer is one SKIPPED occurrence per date, in order.
  async skipBatch(
    userId: string,
    taskId: string,
    body: {
      dueDates: string[];
      reason?: null | string;
      reasonKey?: null | RoutineSkipReasonKey;
    },
  ): Promise<SkipBatchApiType> {
    const { accessibleOwners } = await this.access(userId);
    const { minutes, today } = await this.clock(userId);
    // Spec 188 FR 9: skipped dates create no expense; the series follows the task (the open date moved).
    const items = await this.db.runInTransaction(async () => {
      const skipped = await this.skipTaskMarksBatchUseCase.execute({
        accessibleOwners,
        clock: { minutes, today },
        dueDates: body.dueDates,
        skipReason: body.reason ?? undefined,
        skipReasonKey: body.reasonKey ?? undefined,
        taskId,
        userId,
      });

      await this.expense.syncAfterTaskWrite({
        accessibleOwners,
        clock: { minutes, today },
        strict: false,
        taskId,
      });

      return skipped;
    });
    const snapshots = await this.stock.snapshots(
      items.map((item) => item.task),
      accessibleOwners,
    );
    const plans = await this.planSummaries([taskId]);
    const goals = await this.goalDaysOf(
      items.map((item) => ({ dueDate: item.dueDate, task: item.task })),
    );

    return {
      items: items.map((item) =>
        toOccurrenceOutput(item, undefined, undefined, snapshots, plans, undefined, goals),
      ),
    };
  }

  // Spec 182: the history of one task (month calendar, streak, record, completion, doers). Names come from the user records
  // (id and name only, never the e-mail); an id with no name is a deleted account ("Former member").
  async taskHistory(
    userId: string,
    taskId: string,
    query: { month?: string; period?: HistoryPeriod },
  ): Promise<TaskHistoryApiType> {
    const { accessibleOwners, familyNames } = await this.access(userId);
    const { timeZone, ...clock } = await this.clock(userId);
    const data = await this.getTaskHistoryUseCase.execute({
      ...query,
      accessibleOwners,
      clock,
      taskId,
      timeZone,
      userId,
    });
    const names = await this.userNames([userId, ...data.userIds]);
    const snapshots = await this.stock.snapshots([data.task], accessibleOwners);
    const people: TaskHistoryApiType['people'] = {};

    for (const [id, name] of names) {
      people[id] = { kind: id === userId ? 'VIEWER' : 'MEMBER', name };
    }

    // Spec 190 FR 13: ONE grouped statement for the days of the month.
    const counts = await this.comments.occurrenceCounts(
      userId,
      data.days.map((day) => ({
        dueDate: day.date,
        personal: data.routine.owner === OwnerType.USER,
        taskId,
      })),
    );

    // Spec 191 FR 20: ONE read of the goal days covering the month shown and the last 30 days; the series comes from the same rows.
    const goalRead = data.goalWindow ? await this.goalHistoryOf(data, taskId, clock.today) : null;
    const goalDays = new Map(
      (goalRead?.stored ?? []).map((day) => [goalDayKey(day.taskId, day.dueDate), day]),
    );

    return {
      countFrom: data.countFrom,
      days: data.days.map((day) => ({
        ...day,
        ...commentsOf(counts, taskId, day.date),
        ...historyGoalOf(goalDays, data.task, day.date, clock.today),
        mark: day.mark ? { ...day.mark, markedAt: day.mark.markedAt.toISOString() } : null,
      })),
      ...(goalRead?.series ? { goalSeries: goalRead.series } : {}),
      month: data.month,
      people,
      range: data.range,
      routine: {
        color: data.routine.color,
        icon: data.routine.icon,
        id: data.routine.id,
        name: data.routine.name,
        owner: {
          id: data.routine.ownerId,
          name:
            data.routine.owner === OwnerType.FAMILY
              ? (familyNames.get(data.routine.ownerId) ?? '')
              : '',
          type: data.routine.owner,
        },
        readOnly: data.readOnly,
      },
      stats: data.stats
        ? {
            ...data.stats,
            doers: data.stats.doers
              ? data.stats.doers
                  .map((doer) => {
                    const name = doer.userId === null ? undefined : names.get(doer.userId);

                    return {
                      count: doer.count,
                      former: name === undefined,
                      name: name ?? '',
                      userId: doer.userId,
                    };
                  })
                  .sort(
                    (left, right) =>
                      right.count - left.count || left.name.localeCompare(right.name),
                  )
              : null,
          }
        : null,
      task: {
        ...toTaskOutput(data.task, toLinksOutput(data.task.stockLinks, snapshots)),
        archivedOn: data.window.archivedOn,
      },
      timeZone,
      today: clock.today,
    };
  }

  async taskTurns(
    userId: string,
    taskId: string,
    query: { from?: string; to?: string },
  ): Promise<TaskTurnsApiType> {
    const { accessibleOwners } = await this.access(userId);
    const { minutes, today } = await this.clock(userId);
    const now = new Date();
    const turns = await this.getTaskTurnsUseCase.execute({
      ...query,
      accessibleOwners,
      clock: { minutes, today },
      now,
      taskId,
      userId,
    });
    const requests = turns.items.flatMap((item) => (item.request ? [item.request] : []));
    const views = await this.swapViews(requests, now);

    return {
      items: turns.items.map((item) => ({
        canRequest: item.canRequest,
        dueDate: item.dueDate,
        override: item.override ? toOverrideOutput(item.override) : null,
        ownerUserId: item.ownerUserId,
        request: item.request ? (views.get(item.request.id) as SwapRequestApiType) : null,
      })),
      task: turns.task,
    };
  }

  async update(userId: string, id: string, body: Body): Promise<RoutineItemApiType> {
    const { accessibleOwners, familyNames } = await this.access(userId);
    const { today } = await this.clock(userId);
    const iconCatalog = await this.iconCatalog(body.icon);

    // Spec 186: an owner move relinks the stock items and every archive, reactivation or move re-syncs the scheduled demand.
    return this.db.runInTransaction(async () => {
      const routine = await this.updateRoutineUseCase.execute({
        ...body,
        accessibleOwners,
        iconCatalog,
        id,
        userId,
      } as never);
      const { needsStockRelink, roomsCleared, taskIds, ...summary } = routine;
      const stockLinksCleared = needsStockRelink
        ? await this.stock.relink({
            accessibleOwners,
            routineId: id,
            targetOwner: { owner: summary.owner, ownerId: summary.ownerId },
          })
        : [];

      await this.stock.syncDemands(taskIds ?? [], today);

      // Spec 188: archiving the routine ends the plans of its tasks; an owner move ends them too (the accounts and cards belong to the
      // old owner) and the answer says how many.
      const expensePlansEnded =
        body.ownerType === undefined ? 0 : await this.expense.endForRoutine(id, 'OWNER_MOVED');

      if (body.archived === true) {
        await this.expense.endForRoutine(id, 'ROUTINE_ARCHIVED');
      }

      return {
        item: toRoutineOutput(summary, familyNames),
        ...(body.ownerType === undefined
          ? {}
          : { expensePlansEnded, roomsCleared, stockLinksCleared }),
      };
    });
  }

  async updateTask(userId: string, taskId: string, body: Body): Promise<TaskItemApiType> {
    const { accessibleOwners } = await this.access(userId);
    const { minutes, today } = await this.clock(userId);
    const { plan, rest } = splitExpensePlan(body);
    const stockFacts = await this.stock.facts(rest, accessibleOwners);
    const clock = { minutes, today };
    // A body with only `expensePlan` changes the plan and nothing else (the task use case refuses an empty update).
    const planOnly = plan !== undefined && Object.keys(rest).length === 0;

    return this.db.runInTransaction(async () => {
      const task = planOnly
        ? await this.expense.writableTask({ accessibleOwners, clock, taskId })
        : await this.updateRoutineTaskUseCase.execute({
            ...rest,
            accessibleOwners,
            clock,
            loadMemberIds: async (familyId: string) => this.memberUserIds(userId, familyId),
            stockFacts,
            taskId,
            userId,
          } as never);

      await this.stock.syncDemands(
        rest.stockItems !== undefined || task.stockLinks.length > 0 ? [task.id] : [],
        today,
      );

      // Spec 191 FR 5: a goal change applies from today on; today's day may reach or leave the goal (the mark follows).
      const goalAfter = (task as UpdatedTask).goalChanged?.after;

      if (goalAfter) {
        await this.reapplyGoalToday({ accessibleOwners, clock, userId }, taskId, goalAfter);
      }

      // Spec 188 FR 4, 5, 11: the plan follows the task write in the same transaction (archive and a removal end it, a plan
      // sets it, any other edit re-syncs it; an edit that makes the task ineligible is refused while the plan exists).
      if (rest.archived === true || plan === null) {
        await this.expense.endForTask(
          [taskId],
          rest.archived === true ? 'TASK_ARCHIVED' : 'PLAN_REMOVED',
        );
      } else if (plan) {
        await this.expense.applyPlan({ accessibleOwners, clock, plan, taskId });
      } else if (rest.archived === undefined) {
        await this.expense.syncAfterTaskWrite({ accessibleOwners, clock, taskId });
      }

      const snapshots = await this.stock.snapshots([task], accessibleOwners);
      const plans = await this.expense.plansForTasks([task.id]);

      return {
        item: toTaskOutput(
          task,
          toLinksOutput(task.stockLinks, snapshots),
          plans.get(task.id) ?? null,
        ),
      };
    });
  }

  // Spec 177 decision 1: one URGENT notice per recipient who left `ROUTINE_SWAP` and the family on, created in the transaction
  // of the write (a failure rolls the write back). The text is composed here, in the locale of each recipient.
  private async noticesPayload(
    userId: string,
    routineId: string,
    access: { accessibleOwners: OwnerAccess[]; familyNames: Map<string, string> },
  ): Promise<RoutineNoticesApiType> {
    const { disabledFamilyIds, preferences } = await this.getNotificationPreferencesUseCase.execute(
      {
        userId,
      },
    );
    const { disabledTypes, quietEndMinute, quietStartMinute } = preferences;
    const result = await this.getRoutineUpcomingRemindersUseCase.execute({
      accessibleOwners: access.accessibleOwners,
      disabledFamilyIds,
      now: new Date(),
      quiet: { endMinute: quietEndMinute, startMinute: quietStartMinute },
      reminderEnabled: !disabledTypes.includes('ROUTINE_REMINDER'),
      routineId,
      timeZone: resolveTimeZone(preferences.timeZone),
      toInstant: localToInstant,
      userId,
    });
    const takers = await this.userNames(
      result.upcoming.flatMap((row) => (row.takenById === null ? [] : [row.takenById])),
    );

    return {
      muted: result.muted,
      quiet:
        quietStartMinute === quietEndMinute
          ? null
          : { end: timeOfMinute(quietEndMinute), start: timeOfMinute(quietStartMinute) },
      routine: {
        id: result.routine.id,
        name: result.routine.name,
        ownerName:
          result.routine.owner === OwnerType.FAMILY
            ? (access.familyNames.get(result.routine.ownerId) ?? '')
            : '',
        ownerType: result.routine.owner,
      },
      timeZone: preferences.timeZone,
      // Spec 183: the report push belongs to the owner, not to one routine: the routine modal never lists it.
      // Spec 189: the points push belongs to the family, not to one routine: the routine modal never lists it either.
      // Spec 190: the comment push is addressed to the person (the 180 mute does not apply), so it is not listed either.
      types: NOTIFICATION_TYPE_GROUPS.ROUTINE.filter(
        (
          type,
        ): type is Exclude<typeof type, 'ROUTINE_COMMENT' | 'ROUTINE_POINTS' | 'ROUTINE_REPORT'> =>
          type !== 'ROUTINE_REPORT' && type !== 'ROUTINE_POINTS' && type !== 'ROUTINE_COMMENT',
      ).map((type) => ({
        enabled: !disabledTypes.includes(type),
        type,
      })),
      upcoming: result.upcoming.map((row) => ({
        dueDate: row.dueDate,
        skipped: row.skipped,
        takenBy:
          row.takenById === null
            ? null
            : { id: row.takenById, name: takers.get(row.takenById) ?? '' },
        taskId: row.taskId,
        taskName: row.taskName,
        time: row.time,
        whose: row.whose,
      })),
    };
  }

  private async notify(
    events: {
      actorName: string;
      dueDate: string;
      event: 'ACCEPTED' | 'CHANGED' | 'REFUSED' | 'REQUEST' | 'TAKEN';
      familyId: string;
      occurrence: SwapOccurrenceApiType;
      ownerId?: string;
      recipientId: string;
      requestId?: string;
      sourceId: string;
      swapKind?: RoutineSwapKind;
      swapOccurrence?: SwapOccurrenceApiType;
    }[],
    now: Date,
    authorId?: string,
  ): Promise<void> {
    if (events.length === 0) {
      return;
    }

    const recipients = await this.findNotificationUsersUseCase.execute({
      userIds: [...new Set(events.map((event) => event.recipientId))],
    });
    const byUser = new Map(recipients.map((user) => [user.preferences.userId, user]));
    const author = authorId === undefined ? null : await this.userName(authorId);
    const owners = await this.userNames(
      events.flatMap((event) => (event.ownerId ? [event.ownerId] : [])),
    );
    const items: { item: NotificationItemInput; preferences: NotificationPreferences }[] = [];

    for (const event of events) {
      const user = byUser.get(event.recipientId);

      // The same rule as the tick: the type left on and the family not turned off.
      if (
        !user ||
        user.preferences.disabledTypes.includes('ROUTINE_SWAP') ||
        user.disabledFamilyIds.has(event.familyId)
      ) {
        continue;
      }

      const { locale, timeZone } = user.preferences;
      const when = RoutineSwapNoticeCopy.whenLabel(
        {
          dueDate: event.dueDate,
          time: event.occurrence.time,
          today: clockIn(resolveTimeZone(timeZone), now).today,
        },
        locale,
      );

      items.push({
        item: {
          dueDate: event.dueDate,
          module: 'ROUTINE',
          owner: OwnerType.FAMILY,
          ownerId: event.familyId,
          route: `/routines/today?date=${event.dueDate}${event.requestId ? `&request=${event.requestId}` : ''}`,
          snapshot: {
            actorName: author ?? event.actorName,
            description: event.occurrence.taskName,
            ownerName: event.ownerId ? owners.get(event.ownerId) : undefined,
            requestId: event.requestId,
            swapEvent: event.event,
            swapKind: event.swapKind,
            taskName: event.occurrence.taskName,
            theirsName: event.swapOccurrence ? event.occurrence.taskName : undefined,
            when,
            yoursName: event.swapOccurrence?.taskName,
          },
          sourceId: event.sourceId,
          state: 'DUE_TODAY',
          type: 'ROUTINE_SWAP',
          userIds: [event.recipientId],
        },
        preferences: user.preferences,
      });
    }

    await this.createEventNoticesUseCase.execute({ events: items, now });
  }

  // Spec 191 FR 5: today's goal day takes the new amount and the mark follows (the same transaction as the task write).
  private async reapplyGoalToday(
    context: MarkContext,
    taskId: string,
    goal: RoutineTaskGoal,
  ): Promise<void> {
    const { today } = context.clock;
    const recomputed = await this.setGoalDayGoalUseCase.execute({
      dueDate: today,
      goalCents: goal.amountCents,
      taskId,
    });

    if (recomputed?.transition === 'MARK_DONE') {
      await this.applyMarkIn(context, taskId, today, { source: 'GOAL', status: 'DONE' });
    } else if (recomputed?.transition === 'UNDO_DONE') {
      await this.undoMarkIn(context, taskId, today, 'GOAL');
    }
  }

  // Spec 191: the goal days of a history read in ONE statement over the month shown and the last 30 days.
  private async goalHistoryOf(
    data: Awaited<ReturnType<GetTaskHistoryUseCase['execute']>>,
    taskId: string,
    today: string,
  ) {
    const bounds = monthBounds(data.month);
    const last30 = addDays(today, -(GOAL_CHART_DAYS - 1));

    return this.getGoalSeriesUseCase.execute({
      countFrom: data.countFrom,
      currentGoalCents: data.task.goal?.amountCents ?? null,
      dueDates: data.goalWindow?.dueDates ?? [],
      from: bounds.from < last30 ? bounds.from : last30,
      skippedDates: data.goalWindow?.skippedDates ?? [],
      taskId,
      to: bounds.to > today ? bounds.to : today,
      today,
    });
  }

  // Spec 191: the stored goal days of the goal tasks among `items` in ONE grouped statement (no statement without a goal task).
  private async goalDaysOf(
    items: { dueDate: string; task: { goal: null | RoutineTaskGoal; id: string } }[],
  ): Promise<Map<string, RoutineGoalDay>> {
    return this.getGoalDaysUseCase.execute({
      pairs: items
        .filter((item) => item.task.goal !== null)
        .map((item) => ({ dueDate: item.dueDate, taskId: item.task.id })),
    });
  }

  // Spec 189 FR 9, 22, 24: the families with points on (the user's readable ones) and the requests the viewer can answer, in ONE read.
  private async pointsContext(
    userId: string,
    accessibleOwners: OwnerAccess[],
    today: string,
  ): Promise<{ context: PointsContext; enabled: ReadonlySet<string> }> {
    const context = await this.getPointsRequestsToAnswerUseCase.execute({
      accessibleOwners,
      today,
      userId,
    });

    return { context, enabled: new Set(context.families.map((family) => family.familyId)) };
  }

  // The display name of one user (never the e-mail); empty when the user is gone.
  // Spec 188: the chip of the tasks on screen in ONE batched read (none without tasks).
  private async planSummaries(taskIds: string[]): Promise<Map<string, ExpensePlanSummaryApiType>> {
    const plans = await this.expense.plansForTasks([...new Set(taskIds)]);

    return new Map([...plans].map(([id, plan]) => [id, toPlanSummary(plan)]));
  }

  private async userName(id: string): Promise<string> {
    return (await this.userNames([id])).get(id) ?? '';
  }

  private async userNames(ids: string[]): Promise<Map<string, string>> {
    const unique = [...new Set(ids)];

    if (unique.length === 0) {
      return new Map();
    }

    const users = await this.findUsersByIdsUseCase.execute({ ids: unique });

    return new Map(users.map((user) => [user.id, user.name]));
  }

  // The API shape of requests: names from the user records (id and name only), task refs in ONE read.
  private async swapViews(
    requests: RoutineSwapRequestEntity[],
    now: Date,
    nobodyLeftIds: string[] = [],
  ): Promise<Map<string, SwapRequestApiType>> {
    const taskIds = requests.flatMap((request) =>
      request.swapTaskId === null ? [request.taskId] : [request.taskId, request.swapTaskId],
    );
    const refs = await this.getSwapTaskRefsUseCase.execute({ taskIds });
    const names = await this.userNames(
      requests.flatMap((request) =>
        [request.requesterId, request.targetUserId, request.resolvedById].filter(
          (id): id is string => id !== null,
        ),
      ),
    );
    function person(id: null | string) {
      return id === null ? null : { id, name: names.get(id) ?? '' };
    }

    return new Map(
      requests.map((request) => [
        request.id,
        {
          createdAt: request.createdAt.toISOString(),
          expiresAt: request.expiresAt.toISOString(),
          familyId: request.familyId,
          id: request.id,
          kind: request.kind,
          message: request.message,
          nobodyLeft: nobodyLeftIds.includes(request.id),
          occurrence: toSwapOccurrence(refs.get(request.taskId), request.taskId, request.dueDate),
          requester: person(request.requesterId),
          resolvedAt: request.resolvedAt ? request.resolvedAt.toISOString() : null,
          resolvedBy: person(request.resolvedById),
          status: effectiveStatus(request, now),
          swapOccurrence:
            request.swapTaskId === null || request.swapDueDate === null
              ? null
              : toSwapOccurrence(
                  refs.get(request.swapTaskId),
                  request.swapTaskId,
                  request.swapDueDate,
                ),
          target: person(request.targetUserId),
        },
      ]),
    );
  }

  // Resolved on every request: the caller plus every family they belong to (archived ones included, read only).
  private async access(
    userId: string,
  ): Promise<{ accessibleOwners: OwnerAccess[]; familyNames: Map<string, string> }> {
    const families = await this.getUserFamilyAccessUseCase.execute(userId);

    return {
      accessibleOwners: [
        { owner: OwnerType.USER, ownerId: userId },
        ...families.map(({ archived, familyId }) => ({
          archived,
          owner: OwnerType.FAMILY,
          ownerId: familyId,
        })),
      ],
      familyNames: new Map(families.map(({ familyId, name }) => [familyId, name])),
    };
  }

  // Spec 174 FR 6: "today" and the minute of the day follow the time zone of the user's preferences.
  private async clock(userId: string): Promise<{ timeZone: string } & LocalClock> {
    const { preferences } = await this.getNotificationPreferencesUseCase.execute({ userId });
    const timeZone = resolveTimeZone(preferences.timeZone);

    return { ...clockIn(timeZone, new Date()), timeZone };
  }

  // FR 1: an icon is checked against the shared catalog only when the request sends one.
  private async iconCatalog(icon: unknown): Promise<string[] | undefined> {
    if (typeof icon !== 'string') {
      return undefined;
    }

    const icons = await this.getCategoryIconsUseCase.execute({});

    return icons.map((entry) => entry.name);
  }

  // Spec 183: the accepted members of the families in scope and the names of the viewer and the members (one read).
  private async reportPeople(
    userId: string,
    accessibleOwners: OwnerAccess[],
    ownerId: string,
  ): Promise<{ memberIdsByFamily: Map<string, string[]>; names: Map<string, string> }> {
    const scope = resolveScope({ accessibleOwners, ownerId, userId });
    const memberIdsByFamily = new Map(
      await Promise.all(
        scope.familyIds.map(
          async (familyId) => [familyId, await this.memberUserIds(userId, familyId)] as const,
        ),
      ),
    );
    const names = await this.userNames([userId, ...[...memberIdsByFamily.values()].flat()]);

    return { memberIdsByFamily, names };
  }

  // Section 4: the accepted members of the family; an unreadable family has none.
  private async memberUserIds(userId: string, familyId: string): Promise<string[]> {
    try {
      const members = await this.getFamilyMembersUseCase.execute({ familyId, userId });

      return members.flatMap((member) =>
        member.status === FamilyMemberStatus.JOINED && member.userId ? [member.userId] : [],
      );
    } catch {
      return [];
    }
  }
}
