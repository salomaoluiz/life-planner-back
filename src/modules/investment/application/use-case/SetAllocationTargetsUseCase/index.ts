import { Inject, UnprocessableEntityException } from '@nestjs/common';

import {
  SetAllocationTargetsInput,
  SetAllocationTargetsSchema,
} from '@investment/application/dto/Allocation';
import { resolveOwner } from '@investment/application/service/AllocationAssets';
import { ensureOwnerWritable } from '@investment/application/service/OwnerWritable';
import { IAllocationRepository } from '@investment/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

export const TARGETS_SUM_INVALID_CODE = 'TARGETS_SUM_INVALID';

// Spec 139 FR 1-2: the targets of an owner are saved together and must add up to 100%; an empty list clears them.
export class SetAllocationTargetsUseCase implements UseCaseWithParams<
  SetAllocationTargetsInput,
  void
> {
  constructor(
    @Inject('IAllocationRepository') private readonly allocation: IAllocationRepository,
  ) {}

  async execute(params: SetAllocationTargetsInput): Promise<void> {
    const input = validate(SetAllocationTargetsSchema, params);
    const owner = resolveOwner(input.accessibleOwners, input.ownerId);

    ensureOwnerWritable(input.accessibleOwners, owner);

    const sumBp = input.targets.reduce((sum, target) => sum + target.targetBp, 0);

    if (input.targets.length > 0 && sumBp !== 10_000) {
      throw new UnprocessableEntityException({
        code: TARGETS_SUM_INVALID_CODE,
        details: { sumBp },
        message: `The targets add up to ${sumBp / 100}%, they must add up to 100%.`,
      });
    }

    await this.allocation.replaceTargets(owner, input.targets);
  }
}
