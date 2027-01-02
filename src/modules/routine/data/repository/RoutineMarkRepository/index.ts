import { Inject, Injectable } from '@nestjs/common';

import { toCommentEntity } from '@routine/data/datasource/mapper/RoutineCommentMapper';
import { toRoutineEntity } from '@routine/data/datasource/mapper/RoutineMapper';
import { toOverrideEntity } from '@routine/data/datasource/mapper/RoutineSwapMapper';
import { fromDay, toTaskEntity } from '@routine/data/datasource/mapper/RoutineTaskMapper';
import {
  toFloatingMark,
  toMarkEntity,
} from '@routine/data/datasource/mapper/RoutineTaskMarkMapper';
import {
  DayTaskRow,
  IRoutineMarkDatasource,
} from '@routine/data/repository/datasource/IRoutineMarkDatasource';
import { DayTask } from '@routine/domain/entity/DayTask';
import { OwnerAccess } from '@routine/domain/entity/OwnerAccess';
import { RoutineEntity } from '@routine/domain/entity/RoutineEntity';
import { RoutineTaskEntity } from '@routine/domain/entity/RoutineTaskEntity';
import {
  FloatingMark,
  MarkLite,
  ReportMark,
  RoutineTaskMarkEntity,
} from '@routine/domain/entity/RoutineTaskMarkEntity';
import { COMMENT_LIMIT_PER_OCCURRENCE, RoutineErrorCode } from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';
import {
  DoneWeightRow,
  IRoutineMarkRepository,
  MaintenanceMarks,
  MarkTx,
} from '@routine/domain/repository';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

function toDayTask(row: DayTaskRow): DayTask {
  return {
    ...toTaskEntity(row),
    room: row.room
      ? {
          color: row.room.color,
          icon: row.room.icon,
          id: row.room.id,
          name: row.room.name,
          position: row.room.position,
        }
      : null,
    routine: {
      archived: row.routine.archived_at !== null,
      archivedAt: row.routine.archived_at,
      color: row.routine.color,
      icon: row.routine.icon,
      id: row.routine.id,
      name: row.routine.name,
      ownerId: row.routine.owner_id,
      ownerType: row.routine.owner as OwnerType,
    },
  };
}

@Injectable()
export class RoutineMarkRepository implements IRoutineMarkRepository {
  constructor(
    @Inject('IRoutineMarkDatasource') private readonly datasource: IRoutineMarkDatasource,
  ) {}

  async countByRoutine(routineId: string): Promise<number> {
    return this.datasource.countByRoutine(routineId);
  }

  async countByTasks(routineId: string): Promise<Map<string, number>> {
    const rows = await this.datasource.countByTasks(routineId);

    return new Map(rows.map((row) => [row.taskId, row.count]));
  }

  async findDayTasks(owners: Pick<OwnerAccess, 'owner' | 'ownerId'>[]): Promise<DayTask[]> {
    return (await this.datasource.findDayTasks(owners)).map(toDayTask);
  }

  async findFamilyTasks(familyId: string): Promise<DayTask[]> {
    return this.findDayTasks([{ owner: OwnerType.FAMILY, ownerId: familyId }]);
  }

  async findMaintenanceMarks(input: {
    from: string;
    taskIds: string[];
    to: string;
  }): Promise<MaintenanceMarks> {
    const rows = await this.datasource.findMaintenanceMarks(input);
    const result: MaintenanceMarks = { lastDone: new Map(), latest: new Map(), window: [] };

    for (const row of rows) {
      if (row.kind === 'WINDOW') {
        result.window.push(toMarkEntity(row));
      } else if (row.kind === 'LATEST') {
        result.latest.set(row.task_id, toFloatingMark(row));
      } else {
        result.lastDone.set(row.task_id, toMarkEntity(row));
      }
    }

    return result;
  }

  async findMarks(input: {
    floatingTaskIds?: string[];
    from: string;
    onceTaskIds: string[];
    taskIds: string[];
    to: string;
  }): Promise<(FloatingMark | RoutineTaskMarkEntity)[]> {
    const rows = await this.datasource.findMarks(input);

    return rows.map((row) =>
      row.closed_since_rotation === null ? toMarkEntity(row) : toFloatingMark(row),
    );
  }

  async findMarkSummaries(input: {
    floatingTaskIds?: string[];
    from: string;
    routineId: string;
  }): Promise<MarkLite[]> {
    const rows = await this.datasource.findMarkSummaries(input);

    return rows.map((row) => ({
      doneOn: fromDay(row.done_on),
      dueDate: fromDay(row.due_date),
      status: row.status as MarkLite['status'],
      taskId: row.task_id,
    }));
  }

  async findReportMarks(input: {
    floatingTaskIds?: string[];
    from: string;
    taskIds: string[];
    to: string;
  }): Promise<ReportMark[]> {
    if (input.taskIds.length === 0) {
      return [];
    }

    return (await this.datasource.findReportMarks(input)).map((row) => ({
      doneById: row.done_by_id,
      doneOn: fromDay(row.done_on),
      dueDate: fromDay(row.due_date),
      status: row.status as ReportMark['status'],
      taskId: row.task_id,
      turnUserId: row.turn_user_id,
      weight: row.weight,
    }));
  }

  async findTaskForMark(
    taskId: string,
  ): Promise<{ routine: RoutineEntity; task: RoutineTaskEntity } | null> {
    const row = await this.datasource.findTaskForMark(taskId);

    return row ? { routine: toRoutineEntity(row.routine), task: toTaskEntity(row) } : null;
  }

  async findTaskMarks(input: {
    floating?: boolean;
    from: string;
    once: boolean;
    taskId: string;
    to: string;
  }): Promise<RoutineTaskMarkEntity[]> {
    return (await this.datasource.findTaskMarks(input)).map(toMarkEntity);
  }

  async findTimedTasks(input: {
    from: string;
    owners?: Pick<OwnerAccess, 'owner' | 'ownerId'>[];
    routineId?: string;
    to: string;
  }): Promise<DayTask[]> {
    return (await this.datasource.findTimedTasks(input)).map(toDayTask);
  }

  async findWeekTasks(owners: Pick<OwnerAccess, 'owner' | 'ownerId'>[]): Promise<DayTask[]> {
    return (await this.datasource.findWeekTasks(owners)).map(toDayTask);
  }

  async sumDoneWeights(input: {
    familyId: string;
    from: string;
    to: string;
  }): Promise<DoneWeightRow[]> {
    const rows = await this.datasource.sumDoneWeights(input);

    return rows.map((row) => ({
      doneById: row.doneById,
      marks: Number(row.marks),
      taskId: row.taskId,
      weight: Number(row.weight),
    }));
  }

  async withTaskLock<T>(taskId: string, work: (marks: MarkTx) => Promise<T>): Promise<T> {
    return this.datasource.withTaskLock(taskId, async (unit) =>
      work({
        countDoneInRange: async (id, from, to, exceptDueDate) =>
          unit.countDoneInRange(id, from, to, exceptDueDate),
        createComment: async (write) => {
          const row = await unit.createComment(write, COMMENT_LIMIT_PER_OCCURRENCE);

          if (row === null) {
            throw new RoutineError(
              RoutineErrorCode.COMMENT_LIMIT,
              'The occurrence reached the comment limit',
            );
          }

          return toCommentEntity(row);
        },
        createMany: async (writes) => (await unit.createMany(writes)).map(toMarkEntity),
        delete: async (id, dueDate) => unit.delete(id, dueDate),
        expireOpenRequests: async (id, dueDate) => unit.expireOpenRequests(id, dueDate),
        expireOpenRequestsOn: async (id, dueDates) => unit.expireOpenRequestsOn(id, dueDates),
        find: async (id, dueDate) => {
          const row = await unit.find(id, dueDate);

          return row ? toMarkEntity(row) : null;
        },
        findMany: async (id, dueDates) => (await unit.findMany(id, dueDates)).map(toMarkEntity),
        findOverride: async (id, dueDate) => {
          const row = await unit.findOverride(id, dueDate);

          return row ? toOverrideEntity(row) : null;
        },
        findOverrides: async (id, dueDates) =>
          (await unit.findOverrides(id, dueDates)).map(toOverrideEntity),
        findPointsSettings: async (familyId) => {
          const row = await unit.findPointsSettings(familyId);

          return row
            ? {
                enabled: row.enabled,
                goalPoints: row.goal_points,
                goalReachedMonth: row.goal_reached_month,
                goalReward: row.goal_reward,
              }
            : null;
        },
        latest: async (id) => {
          const row = await unit.latest(id);

          return row ? toFloatingMark(row) : null;
        },
        markGoalReached: async (familyId, month) => unit.markGoalReached(familyId, month),
        previousTo: async (id, dueDate) => {
          const row = await unit.previousTo(id, dueDate);

          return row ? toMarkEntity(row) : null;
        },
        setExpenseRow: async (id, dueDate, expenseRowId) =>
          unit.setExpenseRow(id, dueDate, expenseRowId),
        sumFamilyPointsInMonth: async (familyId, month, except) =>
          unit.sumFamilyPointsInMonth(familyId, month, except),
        upsert: async (write) => toMarkEntity(await unit.upsert(write)),
      }),
    );
  }
}
