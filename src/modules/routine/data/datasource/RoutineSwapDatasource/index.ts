import { Injectable } from '@nestjs/common';

import { Prisma } from '@db/client';
import { toOverrideData, toRequestCreate } from '@routine/data/datasource/mapper/RoutineSwapMapper';
import { toDay } from '@routine/data/datasource/mapper/RoutineTaskMapper';
import {
  IRoutineSwapDatasource,
  ISwapUnitDatasource,
  RequestRow,
  RequestWithDismissalsRow,
  TaskRefRow,
} from '@routine/data/repository/datasource/IRoutineSwapDatasource';
import {
  RoutineErrorCode,
  RoutineSwapResolution,
  RoutineSwapStatus,
  SwapNotAllowedReason,
} from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';
import { Database } from '@shared/infra/db/Database';

type Tx = Prisma.TransactionClient;

function occurrenceFilter(taskId: string, dueDate: string): Prisma.RoutineSwapRequestWhereInput {
  return {
    OR: [
      { due_date: toDay(dueDate), task_id: taskId },
      { swap_due_date: toDay(dueDate), swap_task_id: taskId },
    ],
    status: RoutineSwapStatus.OPEN,
  };
}
// The partial unique index lets one OPEN request live on a main occurrence: a second writer answers ALREADY_REQUESTED.
function openTaken(error: unknown): unknown {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    return new RoutineError(
      RoutineErrorCode.SWAP_NOT_ALLOWED,
      'The occurrence is already requested',
      {
        reason: SwapNotAllowedReason.ALREADY_REQUESTED,
      },
    );
  }

  return error;
}
function unitOf(tx: Tx): ISwapUnitDatasource {
  return {
    addDismissal: async (requestId, userId) => {
      await tx.routineSwapRequestDismissal.upsert({
        create: { request_id: requestId, user_id: userId },
        update: {},
        where: { request_id_user_id: { request_id: requestId, user_id: userId } },
      });
    },
    deleteOverride: async (taskId, dueDate) => {
      await tx.routineTaskTurnOverride.deleteMany({
        where: { due_date: toDay(dueDate), task_id: taskId },
      });
    },
    dismissals: async (requestId) =>
      (
        await tx.routineSwapRequestDismissal.findMany({
          select: { user_id: true },
          where: { request_id: requestId },
        })
      ).map((row) => row.user_id),
    expireDue: async (taskIds, now) => {
      const result = await tx.routineSwapRequest.updateMany({
        data: {
          resolution: RoutineSwapResolution.TIME,
          resolved_at: now,
          status: RoutineSwapStatus.EXPIRED,
        },
        where: {
          expires_at: { lte: now },
          OR: [{ task_id: { in: taskIds } }, { swap_task_id: { in: taskIds } }],
          status: RoutineSwapStatus.OPEN,
        },
      });

      return result.count;
    },
    findOverride: async (taskId, dueDate) =>
      tx.routineTaskTurnOverride.findUnique({
        where: { task_id_due_date: { due_date: toDay(dueDate), task_id: taskId } },
      }),
    findRequest: async (id) => tx.routineSwapRequest.findUnique({ where: { id } }),
    insertRequest: async (write) => {
      try {
        return await tx.routineSwapRequest.create({ data: toRequestCreate(write) });
      } catch (error) {
        throw openTaken(error);
      }
    },
    markState: async (taskId, dueDate) =>
      tx.routineTaskMark.findUnique({
        where: { task_id_due_date: { due_date: toDay(dueDate), task_id: taskId } },
      }),
    openRequestsOn: async (taskId, dueDate) =>
      tx.routineSwapRequest.findMany({ where: occurrenceFilter(taskId, dueDate) }),
    resolveRequest: async (id, patch) =>
      tx.routineSwapRequest.update({
        data: {
          resolution: patch.resolution,
          resolved_at: patch.resolvedAt,
          resolved_by_id: patch.resolvedById,
          status: patch.status,
        },
        where: { id },
      }),
    upsertOverride: async (write) =>
      tx.routineTaskTurnOverride.upsert({
        create: {
          ...toOverrideData(write),
          due_date: toDay(write.dueDate),
          task_id: write.taskId,
        },
        update: toOverrideData(write),
        where: { task_id_due_date: { due_date: toDay(write.dueDate), task_id: write.taskId } },
      }),
  };
}

// Spec 177: requests, dismissals and overrides. Uses `this.db.client`, so every call joins the ambient transaction of a write route.
@Injectable()
export class RoutineSwapDatasource implements IRoutineSwapDatasource {
  constructor(private readonly db: Database) {}

  async cancelOpenForMember(familyId: string, userId: string): Promise<number> {
    const result = await this.db.client.routineSwapRequest.updateMany({
      data: {
        resolution: RoutineSwapResolution.MEMBER_LEFT,
        resolved_at: new Date(),
        status: RoutineSwapStatus.CANCELLED,
      },
      where: {
        family_id: familyId,
        OR: [{ requester_id: userId }, { target_user_id: userId }],
        status: RoutineSwapStatus.OPEN,
      },
    });

    return result.count;
  }

  async cancelOpenForRoutine(
    routineId: string,
    resolution: RoutineSwapResolution,
  ): Promise<number> {
    const result = await this.db.client.routineSwapRequest.updateMany({
      data: { resolution, resolved_at: new Date(), status: RoutineSwapStatus.CANCELLED },
      where: {
        OR: [{ task: { routine_id: routineId } }, { swap_task: { routine_id: routineId } }],
        status: RoutineSwapStatus.OPEN,
      },
    });

    return result.count;
  }

  async cancelOpenForTask(taskId: string, resolution: RoutineSwapResolution): Promise<number> {
    const result = await this.db.client.routineSwapRequest.updateMany({
      data: {
        resolution,
        resolved_at: new Date(),
        status: RoutineSwapStatus.CANCELLED,
      },
      where: {
        OR: [{ task_id: taskId }, { swap_task_id: taskId }],
        status: RoutineSwapStatus.OPEN,
      },
    });

    return result.count;
  }

  async deleteDismissalsByUser(familyId: string, userId: string): Promise<number> {
    const result = await this.db.client.routineSwapRequestDismissal.deleteMany({
      where: { request: { family_id: familyId }, user_id: userId },
    });

    return result.count;
  }

  async deleteOverridesByDates(taskId: string, dueDates: string[]): Promise<number> {
    if (dueDates.length === 0) {
      return 0;
    }

    const result = await this.db.client.routineTaskTurnOverride.deleteMany({
      where: { due_date: { in: dueDates.map(toDay) }, task_id: taskId },
    });

    return result.count;
  }

  async deleteOverridesByUser(familyId: string, userId: string): Promise<number> {
    const result = await this.db.client.routineTaskTurnOverride.deleteMany({
      where: { task: { routine: { owner: 'FAMILY', owner_id: familyId } }, user_id: userId },
    });

    return result.count;
  }

  // Non-OPEN rows older than the cutoff by `COALESCE(resolved_at, updated_at)`, and OPEN rows expired for longer than that.
  async deleteResolvedBefore(cutoff: Date): Promise<number> {
    const result = await this.db.client.routineSwapRequest.deleteMany({
      where: {
        OR: [
          { resolved_at: { lt: cutoff }, status: { not: RoutineSwapStatus.OPEN } },
          {
            resolved_at: null,
            status: { not: RoutineSwapStatus.OPEN },
            updated_at: { lt: cutoff },
          },
          { expires_at: { lt: cutoff }, status: RoutineSwapStatus.OPEN },
        ],
      },
    });

    return result.count;
  }

  async expireDueForFamilies(familyIds: string[], now: Date): Promise<number> {
    if (familyIds.length === 0) {
      return 0;
    }

    const result = await this.db.client.routineSwapRequest.updateMany({
      data: {
        resolution: RoutineSwapResolution.TIME,
        resolved_at: now,
        status: RoutineSwapStatus.EXPIRED,
      },
      where: {
        expires_at: { lte: now },
        family_id: { in: familyIds },
        status: RoutineSwapStatus.OPEN,
      },
    });

    return result.count;
  }

  async findOpenIds(ids: string[], now: Date): Promise<string[]> {
    if (ids.length === 0) {
      return [];
    }

    const rows = await this.db.client.routineSwapRequest.findMany({
      select: { id: true },
      where: { expires_at: { gt: now }, id: { in: ids }, status: RoutineSwapStatus.OPEN },
    });

    return rows.map((row) => row.id);
  }

  async findOverridesBetween(taskIds: string[], from: string, to: string) {
    if (taskIds.length === 0) {
      return [];
    }

    return this.db.client.routineTaskTurnOverride.findMany({
      where: { due_date: { gte: toDay(from), lte: toDay(to) }, task_id: { in: taskIds } },
    });
  }

  async findRequest(id: string): Promise<null | RequestRow> {
    return this.db.client.routineSwapRequest.findUnique({ where: { id } });
  }

  async findTaskRefs(taskIds: string[]): Promise<TaskRefRow[]> {
    if (taskIds.length === 0) {
      return [];
    }

    return this.db.client.routineTask.findMany({
      relationLoadStrategy: 'join',
      select: {
        day_period: true,
        id: true,
        name: true,
        routine: { select: { id: true, name: true } },
        time_kind: true,
        time_of_day: true,
        weight: true,
      },
      where: { id: { in: taskIds } },
    });
  }

  // ONE joined read: the OPEN requests of the families that the user sent, receives or may take (open to the family),
  // plus the ones resolved since `since`; the dismissals travel with them.
  async findRequestsForFamilies(input: {
    familyIds: string[];
    since: Date;
    userId: string;
  }): Promise<RequestWithDismissalsRow[]> {
    if (input.familyIds.length === 0) {
      return [];
    }

    return this.db.client.routineSwapRequest.findMany({
      include: { dismissals: { select: { user_id: true } } },
      orderBy: [{ expires_at: 'asc' }, { id: 'asc' }],
      relationLoadStrategy: 'join',
      where: {
        AND: [
          {
            OR: [{ status: RoutineSwapStatus.OPEN }, { resolved_at: { gte: input.since } }],
          },
          {
            OR: [
              { requester_id: input.userId },
              { target_user_id: input.userId },
              { target_user_id: null },
            ],
          },
        ],
        family_id: { in: input.familyIds },
      },
    });
  }

  // The task rows are locked FOR UPDATE in id order, so two writers on the same tasks never deadlock.
  async withTasksLock<T>(
    taskIds: string[],
    work: (unit: ISwapUnitDatasource) => Promise<T>,
  ): Promise<T> {
    const ids = [...new Set(taskIds)].sort();

    return this.db.client.$transaction(async (tx) => {
      if (ids.length > 0) {
        await tx.$queryRaw`SELECT "id" FROM "routine_tasks" WHERE "id" IN (${Prisma.join(ids)}) ORDER BY "id" FOR UPDATE`;
      }

      return work(unitOf(tx));
    });
  }
}
