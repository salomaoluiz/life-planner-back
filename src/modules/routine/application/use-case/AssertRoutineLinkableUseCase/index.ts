import { Inject, NotFoundException } from '@nestjs/common';

import {
  AssertRoutineLinkableInput,
  AssertRoutineLinkableSchema,
  LinkableRoutine,
} from '@routine/application/dto/RoutineLink';
import { assertRoutineWritable, routineRefusal } from '@routine/application/service/RoutineAccess';
import { hasOwnerAccess } from '@routine/domain/entity/OwnerAccess';
import { RoutineErrorCode } from '@routine/domain/enum';
import { IRoutineRepository } from '@routine/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 187: the routine a finance link goes to. ONE joined read (routine + tasks). 404 when it is absent or unreadable
// (never confirm other owners' ids); a write also needs a writable owner and an active routine; a task must be an
// active task of the routine.
export class AssertRoutineLinkableUseCase implements UseCaseWithParams<
  AssertRoutineLinkableInput,
  LinkableRoutine
> {
  constructor(@Inject('IRoutineRepository') private readonly routines: IRoutineRepository) {}

  async execute(params: AssertRoutineLinkableInput): Promise<LinkableRoutine> {
    const input = validate(AssertRoutineLinkableSchema, params);
    const found = await this.routines.findRoutineWithTasks(input.id);

    if (!found || !hasOwnerAccess(input.accessibleOwners, found.routine)) {
      throw new NotFoundException();
    }

    const { routine, tasks } = found;

    if (input.write) {
      assertRoutineWritable(routine, input.accessibleOwners);
    }

    if (input.taskId !== undefined) {
      const task = tasks.find((candidate) => candidate.id === input.taskId);

      if (!task || task.archived) {
        throw routineRefusal(
          RoutineErrorCode.TASK_NOT_IN_ROUTINE,
          'The task is not an active task of the routine',
        );
      }
    }

    return {
      routine: {
        archived: routine.archivedAt !== null,
        id: routine.id,
        name: routine.name,
        ownerId: routine.ownerId,
        ownerType: routine.owner,
      },
      taskId: input.taskId ?? null,
      tasks,
    };
  }
}
