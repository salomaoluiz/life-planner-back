import { Injectable } from '@nestjs/common';

import { Prisma } from '@db/client';
import { insertComment } from '@routine/data/datasource/RoutineCommentDatasource/insert';
import { toDay } from '@routine/data/datasource/mapper/RoutineTaskMapper';
import { toMarkData } from '@routine/data/datasource/mapper/RoutineTaskMarkMapper';
import { TASK_INCLUDE } from '@routine/data/repository/datasource/IRoutineDatasource';
import {
  DAY_TASK_INCLUDE,
  DayTaskRow,
  FloatingMarkRow,
  IMarkUnitDatasource,
  IRoutineMarkDatasource,
  MaintenanceMarkRow,
  MarkRow,
  MarkSummaryRow,
  ReportMarkRow,
  TaskWithRoutineRow,
} from '@routine/data/repository/datasource/IRoutineMarkDatasource';
import { OwnerAccess } from '@routine/domain/entity/OwnerAccess';
import {
  RoutineFrequencyKind,
  RoutineMarkStatus,
  RoutineSwapResolution,
  RoutineSwapStatus,
  RoutineTimeKind,
} from '@routine/domain/enum';
import { DoneWeightRow, RoutineMarkWrite } from '@routine/domain/repository';
import { nextMonthStart } from '@routine/domain/service/RoutinePointsGoal';
import { Database } from '@shared/infra/db/Database';

type Tx = Prisma.TransactionClient;

// Spec 185: the raw statements list the columns of `routine_task_marks` explicitly so the UNION branches line up.
const MARK_COLUMNS = Prisma.raw(
  'm."id", m."task_id", m."due_date", m."status", m."done_by_id", m."marked_by_id", m."turn_user_id", m."marked_at", m."done_on", m."skip_reason_key", m."skip_reason", m."weight", m."note", m."stock_gesture_id", m."expense_row_id", m."points", m."created_at", m."updated_at"',
);
// The marks of the task on or after its rotation anchor (0 without a rotation): what `RotationTurn` needs for a floating task.
function closedSinceRotation(alias: string): Prisma.Sql {
  return Prisma.sql`(SELECT count(*)::int FROM "routine_task_marks" x
      JOIN "routine_task_rotations" r ON r."task_id" = x."task_id"
      WHERE x."task_id" = ${Prisma.raw(alias)}."task_id" AND x."due_date" >= r."anchor_date")`;
}
// The latest mark (by due date) of each task of `ids`: one row per task, `DISTINCT ON`.
function latestPerTask(ids: string[], onlyDone = false): Prisma.Sql {
  return Prisma.sql`(SELECT DISTINCT ON (m."task_id") ${MARK_COLUMNS} FROM "routine_task_marks" m
      WHERE m."task_id" = ANY(${ids}::text[])
      ${onlyDone ? Prisma.sql`AND m."status" = 'DONE'::"RoutineMarkStatus"` : Prisma.empty}
      ORDER BY m."task_id", ${onlyDone ? Prisma.sql`m."done_on" DESC, ` : Prisma.empty}m."due_date" DESC)`;
}
// `due_date` is the latest of the task of the row `m`.
const IS_LATEST = Prisma.sql`m."due_date" = (SELECT max(x."due_date") FROM "routine_task_marks" x WHERE x."task_id" = m."task_id")`;

function unitOf(tx: Tx): IMarkUnitDatasource {
  return {
    countDoneInRange: async (taskId, from, to, exceptDueDate) =>
      tx.routineTaskMark.count({
        where: {
          due_date: { gte: toDay(from), lte: toDay(to), not: toDay(exceptDueDate) },
          status: RoutineMarkStatus.DONE,
          task_id: taskId,
        },
      }),
    // Spec 179: ONE insert (no nested create/deleteMany); the batch only writes dates that hold no mark.
    createComment: async (write, limit) => insertComment(tx, write, limit),
    createMany: async (writes) =>
      tx.routineTaskMark.createManyAndReturn({
        data: writes.map((write) => ({
          ...toMarkData(write),
          due_date: toDay(write.dueDate),
          id: write.id,
          task_id: write.taskId,
          turn_user_id: write.turnUserId,
        })),
      }),
    delete: async (taskId, dueDate) => {
      const result = await tx.routineTaskMark.deleteMany({
        where: { due_date: toDay(dueDate), task_id: taskId },
      });

      return result.count > 0;
    },
    // Spec 177 FR 10: marking an occurrence closes the OPEN requests that hold it on either side.
    expireOpenRequests: async (taskId, dueDate) => {
      const result = await tx.routineSwapRequest.updateMany({
        data: {
          resolution: RoutineSwapResolution.MARKED,
          resolved_at: new Date(),
          status: RoutineSwapStatus.EXPIRED,
        },
        where: {
          OR: [
            { due_date: toDay(dueDate), task_id: taskId },
            { swap_due_date: toDay(dueDate), swap_task_id: taskId },
          ],
          status: RoutineSwapStatus.OPEN,
        },
      });

      return result.count;
    },
    // Spec 179: the same close as `expireOpenRequests` for every date of a batch, in ONE update.
    expireOpenRequestsOn: async (taskId, dueDates) => {
      const days = dueDates.map(toDay);
      const result = await tx.routineSwapRequest.updateMany({
        data: {
          resolution: RoutineSwapResolution.MARKED,
          resolved_at: new Date(),
          status: RoutineSwapStatus.EXPIRED,
        },
        where: {
          OR: [
            { due_date: { in: days }, task_id: taskId },
            { swap_due_date: { in: days }, swap_task_id: taskId },
          ],
          status: RoutineSwapStatus.OPEN,
        },
      });

      return result.count;
    },
    find: async (taskId, dueDate) =>
      tx.routineTaskMark.findUnique({
        where: { task_id_due_date: { due_date: toDay(dueDate), task_id: taskId } },
      }),
    findMany: async (taskId, dueDates) =>
      tx.routineTaskMark.findMany({
        where: { due_date: { in: dueDates.map(toDay) }, task_id: taskId },
      }),
    findOverride: async (taskId, dueDate) =>
      tx.routineTaskTurnOverride.findUnique({
        where: { task_id_due_date: { due_date: toDay(dueDate), task_id: taskId } },
      }),
    findOverrides: async (taskId, dueDates) =>
      tx.routineTaskTurnOverride.findMany({
        where: { due_date: { in: dueDates.map(toDay) }, task_id: taskId },
      }),
    // Spec 185: the latest mark of the task (ONE statement) with the marks closed since the rotation anchor.
    latest: async (taskId) => {
      const rows = await tx.$queryRaw<FloatingMarkRow[]>(Prisma.sql`
        SELECT ${MARK_COLUMNS}, ${closedSinceRotation('m')} AS "closed_since_rotation"
        FROM "routine_task_marks" m
        WHERE m."task_id" = ${taskId}
        ORDER BY m."due_date" DESC
        LIMIT 1`);

      return rows[0] ?? null;
    },
    previousTo: async (taskId, dueDate) =>
      tx.routineTaskMark.findFirst({
        orderBy: { due_date: 'desc' },
        where: { due_date: { lt: toDay(dueDate) }, task_id: taskId },
      }),
    // Spec 189: the switch and the goal of the family (ONE read of the settings row; no row = off).
    findPointsSettings: async (familyId) =>
      tx.routinePointsSettings.findUnique({
        select: { enabled: true, goal_points: true, goal_reached_month: true, goal_reward: true },
        where: { family_id: familyId },
      }),
    // Spec 189 FR 19: the push goes once per month, so the row changes only when another month (or none) was stored.
    markGoalReached: async (familyId, month) => {
      const changed = await tx.$executeRaw`UPDATE "routine_points_settings"
        SET "goal_reached_month" = ${month}, "updated_at" = now()
        WHERE "family_id" = ${familyId} AND "goal_reached_month" IS DISTINCT FROM ${month}`;

      return changed > 0;
    },
    setExpenseRow: async (taskId, dueDate, expenseRowId) => {
      await tx.routineTaskMark.updateMany({
        data: { expense_row_id: expenseRowId },
        where: { due_date: toDay(dueDate), task_id: taskId },
      });
    },
    // Spec 189 FR 18: what everybody in the family earned in the month, the replaced mark not counted.
    sumFamilyPointsInMonth: async (familyId, month, except) => {
      const rows = await tx.$queryRaw<{ total: number }[]>(Prisma.sql`
        SELECT COALESCE(SUM(m."points"), 0)::int AS "total"
        FROM "routine_task_marks" m
        JOIN "routine_tasks" t ON t."id" = m."task_id"
        JOIN "routines" r ON r."id" = t."routine_id"
        WHERE r."owner" = 'FAMILY'::"OwnerType" AND r."owner_id" = ${familyId}
          AND m."points" IS NOT NULL
          AND m."done_on" >= ${`${month}-01`}::date AND m."done_on" < ${nextMonthStart(month)}::date
          AND NOT (m."task_id" = ${except.taskId} AND m."due_date" = ${except.dueDate}::date)`);

      return rows[0]?.total ?? 0;
    },
    upsert: async (write: RoutineMarkWrite) =>
      tx.routineTaskMark.upsert({
        create: {
          ...toMarkData(write),
          due_date: toDay(write.dueDate),
          id: write.id,
          task_id: write.taskId,
          turn_user_id: write.turnUserId,
        },
        // The stored turn is kept unless the write carries one.
        update: {
          ...toMarkData(write),
          ...(write.turnUserId === null ? {} : { turn_user_id: write.turnUserId }),
        },
        where: { task_id_due_date: { due_date: toDay(write.dueDate), task_id: write.taskId } },
      }),
  };
}

@Injectable()
export class RoutineMarkDatasource implements IRoutineMarkDatasource {
  constructor(private readonly db: Database) {}

  async countByRoutine(routineId: string): Promise<number> {
    return this.db.client.routineTaskMark.count({ where: { task: { routine_id: routineId } } });
  }

  async countByTasks(routineId: string): Promise<{ count: number; taskId: string }[]> {
    const rows = await this.db.client.routineTaskMark.groupBy({
      _count: { _all: true },
      by: ['task_id'],
      where: { task: { routine_id: routineId } },
    });

    return rows.map((row) => ({ count: row._count._all, taskId: row.task_id }));
  }

  async findDayTasks(owners: Pick<OwnerAccess, 'owner' | 'ownerId'>[]): Promise<DayTaskRow[]> {
    if (owners.length === 0) {
      return [];
    }

    return this.db.client.routineTask.findMany({
      include: DAY_TASK_INCLUDE,
      orderBy: [{ routine: { name: 'asc' } }, { name: 'asc' }, { id: 'asc' }],
      relationLoadStrategy: 'join',
      where: {
        archived_at: null,
        routine: {
          archived_at: null,
          OR: owners.map((access) => ({ owner: access.owner, owner_id: access.ownerId })),
        },
      },
    });
  }

  // ONE statement: the window rows + every row of the ONCE tasks (as before) + the latest mark of every floating task (spec 185,
  // `DISTINCT ON`), which carries `closed_since_rotation`. A mark that is both in the window and the latest comes back once.
  async findMarks(input: {
    floatingTaskIds?: string[];
    from: string;
    onceTaskIds: string[];
    taskIds: string[];
    to: string;
  }): Promise<FloatingMarkRow[]> {
    if (input.taskIds.length === 0) {
      return [];
    }

    const floating = input.floatingTaskIds ?? [];
    const latest =
      floating.length === 0
        ? Prisma.empty
        : Prisma.sql`UNION ALL
          SELECT ${MARK_COLUMNS}, ${closedSinceRotation('m')} AS "closed_since_rotation"
          FROM ${latestPerTask(floating)} m`;
    const rows = await this.db.client.$queryRaw<FloatingMarkRow[]>(Prisma.sql`
      SELECT ${MARK_COLUMNS}, NULL::int AS "closed_since_rotation"
      FROM "routine_task_marks" m
      WHERE m."task_id" = ANY(${input.taskIds}::text[])
        AND (m."due_date" BETWEEN ${input.from}::date AND ${input.to}::date
          OR m."task_id" = ANY(${input.onceTaskIds}::text[]))
      ${latest}`);
    const byId = new Map<string, FloatingMarkRow>();

    for (const row of rows) {
      const seen = byId.get(row.id);

      if (!seen || (seen.closed_since_rotation === null && row.closed_since_rotation !== null)) {
        byId.set(row.id, row);
      }
    }

    return [...byId.values()];
  }

  // Spec 185: the window rows, the latest mark and the latest DONE mark of every task, in ONE statement.
  async findMaintenanceMarks(input: {
    from: string;
    taskIds: string[];
    to: string;
  }): Promise<MaintenanceMarkRow[]> {
    if (input.taskIds.length === 0) {
      return [];
    }

    return this.db.client.$queryRaw<MaintenanceMarkRow[]>(Prisma.sql`
      SELECT 'WINDOW'::text AS "kind", ${MARK_COLUMNS}, NULL::int AS "closed_since_rotation"
      FROM "routine_task_marks" m
      WHERE m."task_id" = ANY(${input.taskIds}::text[])
        AND m."due_date" BETWEEN ${input.from}::date AND ${input.to}::date
      UNION ALL
      SELECT 'LATEST'::text AS "kind", ${MARK_COLUMNS}, ${closedSinceRotation('m')} AS "closed_since_rotation"
      FROM ${latestPerTask(input.taskIds)} m
      UNION ALL
      SELECT 'LAST_DONE'::text AS "kind", ${MARK_COLUMNS}, NULL::int AS "closed_since_rotation"
      FROM ${latestPerTask(input.taskIds, true)} m`);
  }

  // Spec 182: ONE statement for every task of the routine, four scalar columns (no skip reason, no joins).
  async findMarkSummaries(input: {
    floatingTaskIds?: string[];
    from: string;
    routineId: string;
  }): Promise<MarkSummaryRow[]> {
    const floating = input.floatingTaskIds ?? [];

    if (floating.length > 0) {
      return this.db.client.$queryRaw<MarkSummaryRow[]>(Prisma.sql`
        SELECT m."done_on", m."due_date", m."status", m."task_id"
        FROM "routine_task_marks" m
        JOIN "routine_tasks" t ON t."id" = m."task_id"
        WHERE t."routine_id" = ${input.routineId}
          AND (m."due_date" >= ${input.from}::date
            OR (m."task_id" = ANY(${floating}::text[]) AND ${IS_LATEST}))
        ORDER BY m."task_id", m."due_date"`);
    }

    return this.db.client.routineTaskMark.findMany({
      orderBy: [{ task_id: 'asc' }, { due_date: 'asc' }],
      select: { done_on: true, due_date: true, status: true, task_id: true },
      where: { due_date: { gte: toDay(input.from) }, task: { routine_id: input.routineId } },
    });
  }

  // Spec 183: ONE statement, seven scalar columns, ordered by task then due date.
  async findReportMarks(input: {
    floatingTaskIds?: string[];
    from: string;
    taskIds: string[];
    to: string;
  }): Promise<ReportMarkRow[]> {
    const floating = input.floatingTaskIds ?? [];

    if (floating.length > 0) {
      return this.db.client.$queryRaw<ReportMarkRow[]>(Prisma.sql`
        SELECT m."done_by_id", m."done_on", m."due_date", m."status", m."task_id", m."turn_user_id", m."weight"
        FROM "routine_task_marks" m
        WHERE m."task_id" = ANY(${input.taskIds}::text[])
          AND (m."due_date" BETWEEN ${input.from}::date AND ${input.to}::date
            OR (m."task_id" = ANY(${floating}::text[]) AND ${IS_LATEST}))
        ORDER BY m."task_id", m."due_date"`);
    }

    return this.db.client.routineTaskMark.findMany({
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
        due_date: { gte: toDay(input.from), lte: toDay(input.to) },
        task_id: { in: input.taskIds },
      },
    });
  }

  async findTaskForMark(taskId: string): Promise<null | TaskWithRoutineRow> {
    return this.db.client.routineTask.findUnique({
      include: { ...TASK_INCLUDE, routine: true },
      where: { id: taskId },
    });
  }

  // Spec 182: the marks of one task in the range plus, for a ONCE task, all of its marks.
  async findTaskMarks(input: {
    floating?: boolean;
    from: string;
    once: boolean;
    taskId: string;
    to: string;
  }): Promise<MarkRow[]> {
    if (input.floating === true && !input.once) {
      return this.db.client.$queryRaw<MarkRow[]>(Prisma.sql`
        SELECT ${MARK_COLUMNS}
        FROM "routine_task_marks" m
        WHERE m."task_id" = ${input.taskId}
          AND (m."due_date" BETWEEN ${input.from}::date AND ${input.to}::date OR ${IS_LATEST})
        ORDER BY m."due_date"`);
    }

    return this.db.client.routineTaskMark.findMany({
      orderBy: { due_date: 'asc' },
      where: {
        OR: [
          { due_date: { gte: toDay(input.from), lte: toDay(input.to) } },
          ...(input.once ? [{ task_id: input.taskId }] : []),
        ],
        task_id: input.taskId,
      },
    });
  }

  // Spec 180: the tasks the reminder tick reads; the partial index `routine_tasks_exact_time_idx` covers `time_kind = EXACT`.
  async findTimedTasks(input: {
    from: string;
    owners?: Pick<OwnerAccess, 'owner' | 'ownerId'>[];
    routineId?: string;
    to: string;
  }): Promise<DayTaskRow[]> {
    if (input.owners !== undefined && input.owners.length === 0) {
      return [];
    }

    return this.db.client.routineTask.findMany({
      include: DAY_TASK_INCLUDE,
      orderBy: [{ routine: { name: 'asc' } }, { name: 'asc' }, { id: 'asc' }],
      relationLoadStrategy: 'join',
      where: {
        archived_at: null,
        frequency_kind: { in: [RoutineFrequencyKind.INTERVAL, RoutineFrequencyKind.ONCE] },
        OR: [{ end_date: null }, { end_date: { gte: toDay(input.from) } }],
        routine: {
          archived_at: null,
          ...(input.routineId === undefined ? {} : { id: input.routineId }),
          ...(input.owners === undefined
            ? {}
            : {
                OR: input.owners.map((access) => ({
                  owner: access.owner,
                  owner_id: access.ownerId,
                })),
              }),
        },
        start_date: { lte: toDay(input.to) },
        time_kind: RoutineTimeKind.EXACT,
      },
    });
  }

  async findWeekTasks(owners: Pick<OwnerAccess, 'owner' | 'ownerId'>[]): Promise<DayTaskRow[]> {
    if (owners.length === 0) {
      return [];
    }

    return this.db.client.routineTask.findMany({
      include: DAY_TASK_INCLUDE,
      orderBy: [{ routine: { name: 'asc' } }, { name: 'asc' }, { id: 'asc' }],
      relationLoadStrategy: 'join',
      where: {
        routine: {
          OR: owners.map((access) => ({ owner: access.owner, owner_id: access.ownerId })),
        },
      },
    });
  }

  // Spec 176: ONE raw query; the weight of a mark is its stored weight or, for older marks, the current task weight.
  async sumDoneWeights(input: {
    familyId: string;
    from: string;
    to: string;
  }): Promise<DoneWeightRow[]> {
    return this.db.client.$queryRaw<DoneWeightRow[]>`
      SELECT m."done_by_id" AS "doneById", m."task_id" AS "taskId",
        COALESCE(m."weight", t."weight")::int AS "weight", count(*)::int AS "marks"
      FROM "routine_task_marks" m
      JOIN "routine_tasks" t ON t."id" = m."task_id"
      JOIN "routines" r ON r."id" = t."routine_id"
      WHERE r."owner" = 'FAMILY'::"OwnerType" AND r."owner_id" = ${input.familyId}
        AND m."status" = 'DONE'::"RoutineMarkStatus"
        AND m."due_date" BETWEEN ${input.from}::date AND ${input.to}::date
      GROUP BY m."done_by_id", m."task_id", COALESCE(m."weight", t."weight")`;
  }

  // The task row is locked FOR UPDATE first: two writers of the same task run one after the other, so the week
  // target count and the upsert are never interleaved.
  async withTaskLock<T>(
    taskId: string,
    work: (unit: IMarkUnitDatasource) => Promise<T>,
  ): Promise<T> {
    return this.db.client.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "routine_tasks" WHERE "id" = ${taskId} FOR UPDATE`;

      return work(unitOf(tx));
    });
  }
}
