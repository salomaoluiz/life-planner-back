import { Inject } from '@nestjs/common';

import { FilterOpenSwapInput, FilterOpenSwapSchema } from '@routine/application/dto/Swap';
import { IRoutineSwapRepository } from '@routine/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 177 FR 19: the subset of request ids that are still OPEN and not expired (the notification module drops the push of the others).
export class FilterOpenSwapRequestsUseCase implements UseCaseWithParams<
  FilterOpenSwapInput,
  string[]
> {
  constructor(@Inject('IRoutineSwapRepository') private readonly swaps: IRoutineSwapRepository) {}

  async execute(params: FilterOpenSwapInput): Promise<string[]> {
    const input = validate(FilterOpenSwapSchema, params);

    if (input.ids.length === 0) {
      return [];
    }

    return this.swaps.findOpenIds(input.ids, input.now);
  }
}
