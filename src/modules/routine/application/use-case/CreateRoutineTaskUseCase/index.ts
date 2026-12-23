import { Inject } from '@nestjs/common';

import { CreateTaskInput, CreateTaskSchema } from '@routine/application/dto/Routine';
import {
  assertRoutineWritable,
  loadReadableRoutine,
  routineRefusal,
  withRoutineErrors,
} from '@routine/application/service/RoutineAccess';
import { RoutineTaskEntity } from '@routine/domain/entity/RoutineTaskEntity';
import { ROUTINE_LIMITS, RoutineErrorCode } from '@routine/domain/enum';
import { IRoutineRepository } from '@routine/domain/repository';
import { assertAssigneesForOwner, assertDates } from '@routine/domain/service/RoutineRules';
import { parseTaskFrequency } from '@routine/domain/value-object/TaskFrequency';
import { parseTaskTimeOfDay } from '@routine/domain/value-object/TaskTimeOfDay';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { validate } from '@shared/infra/validation';

// Spec 173 FR 5-15: a task of an active routine whose owner is writable.
export class CreateRoutineTaskUseCase implements UseCaseWithParams<
  CreateTaskInput,
  RoutineTaskEntity
> {
  constructor(@Inject('IRoutineRepository') private readonly routines: IRoutineRepository) {}

  async execute(params: CreateTaskInput): Promise<RoutineTaskEntity> {
    const input = validate(CreateTaskSchema, params);

    return withRoutineErrors(async () => {
      const routine = await loadReadableRoutine(
        this.routines,
        input.accessibleOwners,
        input.routineId,
      );

      assertRoutineWritable(routine, input.accessibleOwners);

      const frequency = parseTaskFrequency(input.frequency);
      const time = parseTaskTimeOfDay(input.time);
      const endDate = input.endDate ?? null;

      assertDates(input.startDate, endDate, frequency.kind);

      const assigneeIds = assertAssigneesForOwner({
        assigneeIds: input.assigneeIds,
        memberIds:
          routine.owner === OwnerType.FAMILY ? await input.loadMemberIds(routine.ownerId) : [],
        ownerType: routine.owner,
        ownerUserId: input.userId,
      });

      if (await this.routines.existsTaskName(routine.id, input.name)) {
        throw routineRefusal(RoutineErrorCode.TASK_NAME_TAKEN, 'A task with this name exists');
      }

      if ((await this.routines.countActiveTasks(routine.id)) >= ROUTINE_LIMITS.tasks) {
        throw routineRefusal(RoutineErrorCode.TASK_LIMIT, 'Too many tasks');
      }

      return this.routines.createTask(
        routine.id,
        {
          assigneeIds,
          endDate,
          frequency,
          name: input.name,
          notes: input.notes ?? null,
          startDate: input.startDate,
          time,
        },
        input.userId,
      );
    });
  }
}
