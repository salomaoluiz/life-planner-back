import { Inject } from '@nestjs/common';

import {
  GetRoutineLookupsInput,
  GetRoutineLookupsSchema,
  RoutineLookups,
} from '@routine/application/dto/RoutineLink';
import { IRoutineRepository } from '@routine/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 187: name, color and icon of the READABLE routines among `routineIds` and the names of the asked tasks that
// belong to them. ONE statement; none for an empty input.
export class GetRoutineLookupsUseCase implements UseCaseWithParams<
  GetRoutineLookupsInput,
  RoutineLookups
> {
  constructor(@Inject('IRoutineRepository') private readonly routines: IRoutineRepository) {}

  async execute(params: GetRoutineLookupsInput): Promise<RoutineLookups> {
    const input = validate(GetRoutineLookupsSchema, params);
    const routineIds = [...new Set(input.routineIds)];

    if (routineIds.length === 0 || input.accessibleOwners.length === 0) {
      return { routines: [], tasks: [] };
    }

    return this.routines.findLookups({
      owners: input.accessibleOwners,
      routineIds,
      taskIds: [...new Set(input.taskIds)],
    });
  }
}
