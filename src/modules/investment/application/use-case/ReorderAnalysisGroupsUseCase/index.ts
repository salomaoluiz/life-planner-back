import { Inject } from '@nestjs/common';

import {
  ReorderAnalysisGroupsInput,
  ReorderAnalysisGroupsSchema,
} from '@investment/application/dto/Analysis';
import { resolveOwner } from '@investment/application/service/AllocationAssets';
import { matrixRefusal } from '@investment/application/service/AnalysisAccess';
import { ensureOwnerWritable } from '@investment/application/service/OwnerWritable';
import { IAnalysisRepository } from '@investment/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

export const MATRIX_ORDER_MISMATCH = 'MATRIX_ORDER_MISMATCH';

// Spec 142 FR 25: the list must hold every non-archived group of the owner exactly once.
export class ReorderAnalysisGroupsUseCase implements UseCaseWithParams<
  ReorderAnalysisGroupsInput,
  void
> {
  constructor(@Inject('IAnalysisRepository') private readonly analysis: IAnalysisRepository) {}

  async execute(params: ReorderAnalysisGroupsInput): Promise<void> {
    const input = validate(ReorderAnalysisGroupsSchema, params);
    const owner = resolveOwner(input.accessibleOwners, input.ownerId);

    ensureOwnerWritable(input.accessibleOwners, owner);

    const active = await this.analysis.findGroups(owner, false);
    const wanted = new Set(input.ids);

    if (
      wanted.size !== input.ids.length ||
      wanted.size !== active.length ||
      active.some((group) => !wanted.has(group.id))
    ) {
      throw matrixRefusal(MATRIX_ORDER_MISMATCH, 'The list must hold every active group once');
    }

    await this.analysis.setOrder(owner, input.ids);
  }
}
