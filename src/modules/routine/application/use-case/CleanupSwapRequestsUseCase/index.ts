import { Inject } from '@nestjs/common';

import { CleanupSwapInput, CleanupSwapSchema } from '@routine/application/dto/Swap';
import { SWAP_RETENTION_DAYS } from '@routine/domain/enum';
import { IRoutineSwapRepository } from '@routine/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 177 section 13 question 2: resolved requests (and OPEN ones expired for long) are deleted after 90 days; the marks and
// the overrides keep what the history needs.
export class CleanupSwapRequestsUseCase implements UseCaseWithParams<CleanupSwapInput, number> {
  constructor(@Inject('IRoutineSwapRepository') private readonly swaps: IRoutineSwapRepository) {}

  async execute(params: CleanupSwapInput): Promise<number> {
    const input = validate(CleanupSwapSchema, params);
    const cutoff = new Date(input.now.getTime() - SWAP_RETENTION_DAYS * 86_400_000);

    return this.swaps.deleteResolvedBefore(cutoff);
  }
}
