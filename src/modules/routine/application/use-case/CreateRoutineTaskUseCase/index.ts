import { Inject } from '@nestjs/common';

import { CreateTaskInput, CreateTaskSchema } from '@routine/application/dto/Routine';
import {
  assertRoutineWritable,
  loadReadableRoutine,
  routineRefusal,
  withRoutineErrors,
} from '@routine/application/service/RoutineAccess';
import { RoutineEntity } from '@routine/domain/entity/RoutineEntity';
import { RoutineTaskEntity } from '@routine/domain/entity/RoutineTaskEntity';
import { ROUTINE_LIMITS, RoutineErrorCode } from '@routine/domain/enum';
import { IRoutineRepository, RoutineRotationWrite } from '@routine/domain/repository';
import { anchorFor, assertValid } from '@routine/domain/service/RotationRules';
import {
  assertAssigneesForOwner,
  assertDates,
  assertWeight,
} from '@routine/domain/service/RoutineRules';
import { parseTaskFrequency, TaskFrequency } from '@routine/domain/value-object/TaskFrequency';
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

      const memberIds =
        routine.owner === OwnerType.FAMILY ? await input.loadMemberIds(routine.ownerId) : [];
      // Spec 175: a rotation is validated before the assignees (ROTATION_WITH_ASSIGNEES comes first).
      const rotation =
        input.rotation === undefined
          ? undefined
          : this.rotationWrite({ endDate, frequency, input, memberIds, routine });
      const assigneeIds =
        rotation === undefined
          ? assertAssigneesForOwner({
              assigneeIds: input.assigneeIds,
              memberIds,
              ownerType: routine.owner,
              ownerUserId: input.userId,
            })
          : [];

      const weight = assertWeight({ ownerType: routine.owner, weight: input.weight });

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
          ...(rotation === undefined ? {} : { rotation }),
          startDate: input.startDate,
          time,
          ...(weight === undefined ? {} : { weight }),
        },
        input.userId,
      );
    });
  }

  private rotationWrite(params: {
    endDate: null | string;
    frequency: TaskFrequency;
    input: ReturnType<typeof CreateTaskSchema.parse>;
    memberIds: string[];
    routine: RoutineEntity;
  }): RoutineRotationWrite {
    const { endDate, frequency, input, memberIds, routine } = params;
    const rotation = input.rotation as NonNullable<typeof input.rotation>;
    const { startPosition } = assertValid({
      familyMemberIds: memberIds,
      frequencyKind: frequency.kind,
      hasAssignees: input.assigneeIds.length > 0,
      ownerType: routine.owner,
      rotation,
    });
    const anchor = anchorFor({
      clock: input.clock,
      startPosition,
      task: { endDate, frequency, startDate: input.startDate },
    });

    return { ...anchor, memberIds: rotation.memberIds, unit: rotation.unit };
  }
}
