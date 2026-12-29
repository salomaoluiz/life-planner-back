import { Inject } from '@nestjs/common';

import { UpdateTaskInput, UpdateTaskSchema } from '@routine/application/dto/Routine';
import {
  assertRoutineWritable,
  loadReadableTask,
  routineRefusal,
  withRoutineErrors,
} from '@routine/application/service/RoutineAccess';
import { RoutineEntity } from '@routine/domain/entity/RoutineEntity';
import { RoutineTaskEntity } from '@routine/domain/entity/RoutineTaskEntity';
import { ROUTINE_LIMITS, RoutineErrorCode, RoutineFrequencyKind } from '@routine/domain/enum';
import { IRoutineRepository, RoutineTaskUpdate } from '@routine/domain/repository';
import { assertAssigneesForOwner, assertDates } from '@routine/domain/service/RoutineRules';
import { parseTaskFrequency } from '@routine/domain/value-object/TaskFrequency';
import { parseTaskTimeOfDay } from '@routine/domain/value-object/TaskTimeOfDay';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { validate } from '@shared/infra/validation';

type Input = ReturnType<typeof UpdateTaskSchema.parse>;

// Spec 173 FR 18: edit any subset (frequency, time and assignees replace in full), or archive / reactivate alone.
export class UpdateRoutineTaskUseCase implements UseCaseWithParams<
  UpdateTaskInput,
  RoutineTaskEntity
> {
  constructor(@Inject('IRoutineRepository') private readonly routines: IRoutineRepository) {}

  private async archive(task: RoutineTaskEntity, archived: boolean): Promise<RoutineTaskEntity> {
    if (archived === (task.archivedAt !== null)) {
      return task;
    }

    if (archived) {
      return this.routines.updateTask(task.id, { archivedAt: new Date() });
    }

    // Reactivating checks the name rule and the limit again.
    await this.assertNameFree(task.routineId, task.name, task.id);

    if ((await this.routines.countActiveTasks(task.routineId)) >= ROUTINE_LIMITS.tasks) {
      throw routineRefusal(RoutineErrorCode.TASK_LIMIT, 'Too many tasks');
    }

    return this.routines.updateTask(task.id, { archivedAt: null });
  }

  private async assertNameFree(routineId: string, name: string, exceptId: string): Promise<void> {
    if (await this.routines.existsTaskName(routineId, name, exceptId)) {
      throw routineRefusal(RoutineErrorCode.TASK_NAME_TAKEN, 'A task with this name exists');
    }
  }

  private async changes(
    task: RoutineTaskEntity,
    routine: RoutineEntity,
    input: Input,
  ): Promise<RoutineTaskUpdate> {
    const frequency =
      input.frequency === undefined ? undefined : parseTaskFrequency(input.frequency);
    const time = input.time === undefined ? undefined : parseTaskTimeOfDay(input.time);
    const kind = (frequency ?? task.frequency).kind;
    // Going to ONCE drops the end date; the other kinds keep it unless the client sends one.
    const dropsEnd = kind === RoutineFrequencyKind.ONCE && task.endDate !== null;
    const endDate = input.endDate === undefined && dropsEnd ? null : input.endDate;
    const touchesDates =
      frequency !== undefined || input.startDate !== undefined || input.endDate !== undefined;

    if (touchesDates) {
      assertDates(
        input.startDate ?? task.startDate,
        endDate === undefined ? task.endDate : endDate,
        kind,
      );
    }

    const assigneeIds =
      input.assigneeIds === undefined
        ? undefined
        : assertAssigneesForOwner({
            assigneeIds: input.assigneeIds,
            memberIds:
              routine.owner === OwnerType.FAMILY ? await input.loadMemberIds(routine.ownerId) : [],
            ownerType: routine.owner,
            ownerUserId: input.userId,
          });

    if (input.name !== undefined) {
      await this.assertNameFree(task.routineId, input.name, task.id);
    }

    return {
      assigneeIds,
      endDate,
      frequency,
      name: input.name,
      notes: input.notes,
      startDate: input.startDate,
      time,
    };
  }

  async execute(params: UpdateTaskInput): Promise<RoutineTaskEntity> {
    const input = validate(UpdateTaskSchema, params);

    return withRoutineErrors(async () => {
      const { routine, task } = await loadReadableTask(
        this.routines,
        input.accessibleOwners,
        input.taskId,
      );

      assertRoutineWritable(routine, input.accessibleOwners);

      if (input.archived !== undefined) {
        return this.archive(task, input.archived);
      }

      if (task.archivedAt !== null) {
        throw routineRefusal(RoutineErrorCode.TASK_ARCHIVED, 'The task is archived');
      }

      return this.routines.updateTask(task.id, await this.changes(task, routine, input));
    });
  }
}
