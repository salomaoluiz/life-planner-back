import { Injectable } from '@nestjs/common';

import { Prisma } from '@db/client';
import { toDay } from '@routine/data/datasource/mapper/RoutineTaskMapper';
import { toMarkData } from '@routine/data/datasource/mapper/RoutineTaskMarkMapper';
import { TASK_INCLUDE } from '@routine/data/repository/datasource/IRoutineDatasource';
import {
  DAY_TASK_INCLUDE,
  DayTaskRow,
  IMarkUnitDatasource,
  IRoutineMarkDatasource,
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
import { Database } from '@shared/infra/db/Database';

type Tx = Prisma.TransactionClient;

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

  // Spec 178: the same read as `findDayTasks` without the archived filters (an archived task keeps its marked occurrences).
  async findMarks(input: {
    from: string;
    onceTaskIds: string[];
    taskIds: string[];
    to: string;
  }): Promise<MarkRow[]> {
    if (input.taskIds.length === 0) {
      return [];
    }

    return this.db.client.routineTaskMark.findMany({
      where: {
        OR: [
          { due_date: { gte: toDay(input.from), lte: toDay(input.to) } },
          { task_id: { in: input.onceTaskIds } },
        ],
        task_id: { in: input.taskIds },
      },
    });
  }

  // Spec 182: ONE statement for every task of the routine, four scalar columns (no skip reason, no joins).
  async findMarkSummaries(input: { from: string; routineId: string }): Promise<MarkSummaryRow[]> {
    return this.db.client.routineTaskMark.findMany({
      orderBy: [{ task_id: 'asc' }, { due_date: 'asc' }],
      select: { done_on: true, due_date: true, status: true, task_id: true },
      where: { due_date: { gte: toDay(input.from) }, task: { routine_id: input.routineId } },
    });
  }

  // Spec 183: ONE statement, seven scalar columns, ordered by task then due date.
  async findReportMarks(input: {
    from: string;
    taskIds: string[];
    to: string;
  }): Promise<ReportMarkRow[]> {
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
    from: string;
    once: boolean;
    taskId: string;
    to: string;
  }): Promise<MarkRow[]> {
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
