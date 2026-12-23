import { ForbiddenException, Inject } from '@nestjs/common';

import { CreateRoutineInput, CreateRoutineSchema } from '@routine/application/dto/Routine';
import {
  assertIcon,
  ensureOwnerWritable,
  routineRefusal,
  withRoutineErrors,
} from '@routine/application/service/RoutineAccess';
import { hasOwnerAccess } from '@routine/domain/entity/OwnerAccess';
import { RoutineSummaryView, toSummaryView } from '@routine/domain/entity/RoutineEntity';
import {
  ROUTINE_DEFAULT_COLOR,
  ROUTINE_DEFAULT_ICON,
  ROUTINE_LIMITS,
  RoutineErrorCode,
} from '@routine/domain/enum';
import { IRoutineRepository } from '@routine/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 173 FR 1-4: a routine of the caller or of a family they belong to.
export class CreateRoutineUseCase implements UseCaseWithParams<
  CreateRoutineInput,
  RoutineSummaryView
> {
  constructor(@Inject('IRoutineRepository') private readonly routines: IRoutineRepository) {}

  async execute(params: CreateRoutineInput): Promise<RoutineSummaryView> {
    const input = validate(CreateRoutineSchema, params);

    return withRoutineErrors(async () => {
      const owner = { owner: input.ownerType, ownerId: input.ownerId };

      if (!hasOwnerAccess(input.accessibleOwners, owner)) {
        throw new ForbiddenException('You cannot write to this owner');
      }

      ensureOwnerWritable(input.accessibleOwners, owner);
      assertIcon(input.icon, input.iconCatalog);

      if (await this.routines.existsRoutineName(owner.owner, owner.ownerId, input.name)) {
        throw routineRefusal(
          RoutineErrorCode.ROUTINE_NAME_TAKEN,
          'A routine with this name exists',
        );
      }

      if (
        (await this.routines.countActiveRoutines(owner.owner, owner.ownerId)) >=
        ROUTINE_LIMITS.routines
      ) {
        throw routineRefusal(RoutineErrorCode.ROUTINE_LIMIT, 'Too many routines');
      }

      const routine = await this.routines.createRoutine(
        {
          color: input.color ?? ROUTINE_DEFAULT_COLOR,
          description: input.description ?? null,
          icon: input.icon ?? ROUTINE_DEFAULT_ICON,
          name: input.name,
          owner: input.ownerType,
          ownerId: input.ownerId,
        },
        input.userId,
      );

      return toSummaryView(
        routine,
        { assigneeIds: [], taskCount: 0, taskPreview: [] },
        input.accessibleOwners,
      );
    });
  }
}
