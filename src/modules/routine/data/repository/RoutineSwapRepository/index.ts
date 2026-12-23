import { Inject, Injectable } from '@nestjs/common';

import {
  toOverrideEntity,
  toRequestEntity,
} from '@routine/data/datasource/mapper/RoutineSwapMapper';
import { toTime } from '@routine/data/datasource/mapper/RoutineTaskMapper';
import { toMarkEntity } from '@routine/data/datasource/mapper/RoutineTaskMarkMapper';
import { IRoutineSwapDatasource } from '@routine/data/repository/datasource/IRoutineSwapDatasource';
import { RoutineSwapRequestEntity } from '@routine/domain/entity/RoutineSwapRequestEntity';
import { RoutineTurnOverride } from '@routine/domain/entity/RoutineTurnOverride';
import { RoutineSwapResolution } from '@routine/domain/enum';
import { IRoutineSwapRepository, SwapTaskRef, SwapTx } from '@routine/domain/repository';

@Injectable()
export class RoutineSwapRepository implements IRoutineSwapRepository {
  constructor(
    @Inject('IRoutineSwapDatasource') private readonly datasource: IRoutineSwapDatasource,
  ) {}

  async cancelOpenForMember(familyId: string, userId: string): Promise<number> {
    return this.datasource.cancelOpenForMember(familyId, userId);
  }

  async cancelOpenForRoutine(
    routineId: string,
    resolution: RoutineSwapResolution,
  ): Promise<number> {
    return this.datasource.cancelOpenForRoutine(routineId, resolution);
  }

  async cancelOpenForTask(taskId: string, resolution: RoutineSwapResolution): Promise<number> {
    return this.datasource.cancelOpenForTask(taskId, resolution);
  }

  async deleteDismissalsByUser(familyId: string, userId: string): Promise<number> {
    return this.datasource.deleteDismissalsByUser(familyId, userId);
  }

  async deleteOverridesByUser(familyId: string, userId: string): Promise<number> {
    return this.datasource.deleteOverridesByUser(familyId, userId);
  }

  // One read of the task's overrides, then one delete of the dates that no longer hold.
  async deleteOverridesOutsideSchedule(
    taskId: string,
    isStillValid: (override: RoutineTurnOverride) => boolean,
  ): Promise<number> {
    const rows = await this.datasource.findOverridesBetween([taskId], '2000-01-01', '2100-12-31');
    const stale = rows
      .map(toOverrideEntity)
      .filter((override) => !isStillValid(override))
      .map((override) => override.dueDate);

    return this.datasource.deleteOverridesByDates(taskId, stale);
  }

  async deleteResolvedBefore(cutoff: Date): Promise<number> {
    return this.datasource.deleteResolvedBefore(cutoff);
  }

  async expireDueForFamilies(familyIds: string[], now: Date): Promise<number> {
    return this.datasource.expireDueForFamilies(familyIds, now);
  }

  async findOpenIds(ids: string[], now: Date): Promise<string[]> {
    return this.datasource.findOpenIds(ids, now);
  }

  async findOverridesBetween(
    taskIds: string[],
    from: string,
    to: string,
  ): Promise<RoutineTurnOverride[]> {
    return (await this.datasource.findOverridesBetween(taskIds, from, to)).map(toOverrideEntity);
  }

  async findOverridesForTask(taskId: string, from: string, to: string) {
    return this.findOverridesBetween([taskId], from, to);
  }

  async findRequest(id: string): Promise<null | RoutineSwapRequestEntity> {
    const row = await this.datasource.findRequest(id);

    return row ? toRequestEntity(row) : null;
  }

  async findRequestsForFamilies(input: { familyIds: string[]; since: Date; userId: string }) {
    const rows = await this.datasource.findRequestsForFamilies(input);
    const dismissed = new Map<string, string[]>();
    const requests: RoutineSwapRequestEntity[] = [];

    for (const row of rows) {
      requests.push(toRequestEntity(row));

      if (row.dismissals.length > 0) {
        dismissed.set(
          row.id,
          row.dismissals.map((dismissal) => dismissal.user_id),
        );
      }
    }

    return { dismissed, requests };
  }

  async findTaskRefs(taskIds: string[]): Promise<Map<string, SwapTaskRef>> {
    const rows = await this.datasource.findTaskRefs(taskIds);

    return new Map(
      rows.map((row) => [
        row.id,
        {
          routineId: row.routine.id,
          routineName: row.routine.name,
          taskId: row.id,
          taskName: row.name,
          time: toTime(row),
          weight: row.weight,
        },
      ]),
    );
  }

  async withTasksLock<T>(taskIds: string[], work: (tx: SwapTx) => Promise<T>): Promise<T> {
    return this.datasource.withTasksLock(taskIds, async (unit) =>
      work({
        addDismissal: async (requestId, userId) => unit.addDismissal(requestId, userId),
        deleteOverride: async (taskId, dueDate) => unit.deleteOverride(taskId, dueDate),
        dismissals: async (requestId) => unit.dismissals(requestId),
        expireDue: async (ids, now) => unit.expireDue(ids, now),
        findOverride: async (taskId, dueDate) => {
          const row = await unit.findOverride(taskId, dueDate);

          return row ? toOverrideEntity(row) : null;
        },
        findRequest: async (id) => {
          const row = await unit.findRequest(id);

          return row ? toRequestEntity(row) : null;
        },
        insertRequest: async (write) => toRequestEntity(await unit.insertRequest(write)),
        markState: async (taskId, dueDate) => {
          const row = await unit.markState(taskId, dueDate);

          return row ? toMarkEntity(row) : null;
        },
        openRequestsOn: async (taskId, dueDate) =>
          (await unit.openRequestsOn(taskId, dueDate)).map(toRequestEntity),
        resolveRequest: async (id, patch) => toRequestEntity(await unit.resolveRequest(id, patch)),
        upsertOverride: async (write) => toOverrideEntity(await unit.upsertOverride(write)),
      }),
    );
  }
}
