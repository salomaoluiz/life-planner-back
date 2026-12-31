import { Inject, Injectable } from '@nestjs/common';

import { toRoutineEntity } from '@routine/data/datasource/mapper/RoutineMapper';
import { toArchivedView, toTaskEntity } from '@routine/data/datasource/mapper/RoutineTaskMapper';
import { IRoutineDatasource } from '@routine/data/repository/datasource/IRoutineDatasource';
import { OwnerAccess } from '@routine/domain/entity/OwnerAccess';
import {
  RoutineCounts,
  RoutineEntity,
  RoutineSummaryData,
} from '@routine/domain/entity/RoutineEntity';
import { ArchivedTaskView, RoutineTaskEntity } from '@routine/domain/entity/RoutineTaskEntity';
import {
  IRoutineRepository,
  RoomMoveStep,
  RoutineListParams,
  RoutineListRow,
  RoutineLookupsParams,
  RoutineLookupsRead,
  RoutineTaskUpdate,
  RoutineTaskWrite,
  RoutineUpdate,
  RoutineWithTasks,
  RoutineWrite,
} from '@routine/domain/repository';
import { RotationOutcome } from '@routine/domain/service/RotationRules';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

@Injectable()
export class RoutineRepository implements IRoutineRepository {
  constructor(@Inject('IRoutineDatasource') private readonly datasource: IRoutineDatasource) {}

  async countActiveRoutines(owner: OwnerType, ownerId: string): Promise<number> {
    return this.datasource.countActiveRoutines(owner, ownerId);
  }

  async countActiveTasks(routineId: string): Promise<number> {
    return this.datasource.countActiveTasks(routineId);
  }

  async countByOwners(owners: Pick<OwnerAccess, 'owner' | 'ownerId'>[]): Promise<RoutineCounts> {
    const rows = await this.datasource.countByOwners(owners);

    function of(archived: boolean): number {
      return rows.find((row) => row.archived === archived)?.count ?? 0;
    }

    return { active: of(false), archived: of(true) };
  }

  async createRoutine(write: RoutineWrite, creatorId: string): Promise<RoutineEntity> {
    return toRoutineEntity(await this.datasource.createRoutine(write, creatorId));
  }

  async createRoutineWithTasks(
    write: RoutineWrite,
    tasks: RoutineTaskWrite[],
    creatorId: string,
  ): Promise<{ routine: RoutineEntity; tasks: RoutineTaskEntity[] }> {
    const created = await this.datasource.createRoutineWithTasks(write, tasks, creatorId);

    return { routine: toRoutineEntity(created.routine), tasks: created.tasks.map(toTaskEntity) };
  }

  async createTask(
    routineId: string,
    write: RoutineTaskWrite,
    creatorId: string,
  ): Promise<RoutineTaskEntity> {
    return toTaskEntity(await this.datasource.createTask(routineId, write, creatorId));
  }

  async createTasksLocked(
    routineId: string,
    creatorId: string,
    decide: (current: { count: number; names: string[] }) => RoutineTaskWrite[],
  ): Promise<RoutineTaskEntity[]> {
    const rows = await this.datasource.createTasksLocked(routineId, creatorId, decide);

    return rows.map(toTaskEntity);
  }

  async deleteAssigneesByMember(familyId: string, userId: string): Promise<number> {
    return this.datasource.deleteAssigneesByMember(familyId, userId);
  }

  async deleteByOwner(owner: OwnerType, ownerId: string): Promise<number> {
    return this.datasource.deleteByOwner(owner, ownerId);
  }

  async deleteRoutine(id: string): Promise<number> {
    return this.datasource.deleteRoutine(id);
  }

  async deleteTask(id: string): Promise<void> {
    await this.datasource.deleteTask(id);
  }

  async existsRoutineName(
    owner: OwnerType,
    ownerId: string,
    name: string,
    exceptId?: string,
  ): Promise<boolean> {
    return this.datasource.existsRoutineName(owner, ownerId, name, exceptId);
  }

  async existsTaskName(routineId: string, name: string, exceptId?: string): Promise<boolean> {
    return this.datasource.existsTaskName(routineId, name, exceptId);
  }

  async findArchivedTasks(routineId: string, limit: number): Promise<ArchivedTaskView[]> {
    const rows = await this.datasource.findArchivedTasks(routineId, limit);

    return rows.map(toArchivedView);
  }

  async findLookups(params: RoutineLookupsParams): Promise<RoutineLookupsRead> {
    const rows = await this.datasource.findLookups(params);

    return {
      routines: rows.map(({ color, icon, id, name }) => ({ color, icon, id, name })),
      tasks: rows.flatMap((row) => row.tasks),
    };
  }

  async findRoutineById(id: string): Promise<null | RoutineEntity> {
    const row = await this.datasource.findRoutineById(id);

    return row ? toRoutineEntity(row) : null;
  }

  async findRoutineWithTasks(id: string): Promise<null | RoutineWithTasks> {
    const row = await this.datasource.findRoutineWithTasks(id);

    return row
      ? {
          routine: toRoutineEntity(row),
          tasks: row.tasks.map((task) => ({
            archived: task.archived_at !== null,
            id: task.id,
            name: task.name,
          })),
        }
      : null;
  }

  async findSummary(routineId: string): Promise<RoutineSummaryData> {
    const [row] = await this.datasource.findSummaries([routineId]);

    return row
      ? { assigneeIds: row.assignee_ids, taskCount: row.task_count, taskPreview: row.task_preview }
      : { assigneeIds: [], taskCount: 0, taskPreview: [] };
  }

  async findTaskById(taskId: string): Promise<null | RoutineTaskEntity> {
    const row = await this.datasource.findTaskById(taskId);

    return row ? toTaskEntity(row) : null;
  }

  async findTasksByRoutine(routineId: string, limit: number): Promise<RoutineTaskEntity[]> {
    const rows = await this.datasource.findTasksByRoutine(routineId, limit);

    return rows.map(toTaskEntity);
  }

  // FR 20: two queries, the page (with its sort key) and the summaries of the page.
  async listPage(params: RoutineListParams): Promise<RoutineListRow[]> {
    const rows = await this.datasource.listPage(params);
    const summaries = await this.datasource.findSummaries(rows.map((row) => row.id));

    return rows.map((row) => {
      const summary = summaries.find((item) => item.routine_id === row.id);

      return {
        assigneeIds: summary?.assignee_ids ?? [],
        routine: toRoutineEntity(row),
        sortKey: row.sort_key,
        taskCount: summary?.task_count ?? 0,
        taskPreview: summary?.task_preview ?? [],
      };
    });
  }

  async moveRoutine(
    id: string,
    owner: OwnerType,
    ownerId: string,
    assigneeUserId: string,
    rooms?: RoomMoveStep[],
  ): Promise<RoutineEntity> {
    return toRoutineEntity(
      await this.datasource.moveRoutine(id, owner, ownerId, assigneeUserId, rooms),
    );
  }

  async reanchorRotationsOfMember(
    familyId: string,
    userId: string,
    decide: (task: RoutineTaskEntity) => RotationOutcome,
  ): Promise<number> {
    return this.datasource.reanchorRotationsOfMember(familyId, userId, (row) =>
      decide(toTaskEntity(row)),
    );
  }

  async updateRoutine(id: string, update: RoutineUpdate): Promise<RoutineEntity> {
    return toRoutineEntity(await this.datasource.updateRoutine(id, update));
  }

  async updateTask(id: string, update: RoutineTaskUpdate): Promise<RoutineTaskEntity> {
    return toTaskEntity(await this.datasource.updateTask(id, update));
  }
}
