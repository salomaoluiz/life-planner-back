import { Inject } from '@nestjs/common';

import { UnlinkUserRowsFromFamilyRoutinesInput } from '@finance/application/dto/RoutineLink';
import { IFinanceRoutineRepository } from '@finance/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';

// Spec 187 section 4: a member who leaves (or is removed from) a family loses the links of their personal rows to the
// family's routines; the rows stay in Finances.
export class UnlinkUserRowsFromFamilyRoutinesUseCase implements UseCaseWithParams<
  UnlinkUserRowsFromFamilyRoutinesInput,
  { unlinked: number }
> {
  constructor(
    @Inject('IFinanceRoutineRepository')
    private readonly routineRepository: IFinanceRoutineRepository,
  ) {}

  async execute(params: UnlinkUserRowsFromFamilyRoutinesInput): Promise<{ unlinked: number }> {
    return {
      unlinked: await this.routineRepository.unlinkUserFromFamilyRoutines(
        params.userId,
        params.familyId,
      ),
    };
  }
}
