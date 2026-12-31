import { Inject } from '@nestjs/common';

import { CreateRoutineInput, CreateRoutineSchema } from '@routine/application/dto/Routine';
import { withRoutineErrors } from '@routine/application/service/RoutineAccess';
import { prepareRoutineCreate } from '@routine/application/service/RoutineCreate';
import { RoutineSummaryView, toSummaryView } from '@routine/domain/entity/RoutineEntity';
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
      const write = await prepareRoutineCreate({ ...input, routines: this.routines });
      const routine = await this.routines.createRoutine(write, input.userId);

      return toSummaryView(
        routine,
        { assigneeIds: [], taskCount: 0, taskPreview: [] },
        input.accessibleOwners,
      );
    });
  }
}
