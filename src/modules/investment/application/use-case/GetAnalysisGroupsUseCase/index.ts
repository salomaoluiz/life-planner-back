import { Inject } from '@nestjs/common';

import {
  GetAnalysisGroupsInput,
  GetAnalysisGroupsSchema,
} from '@investment/application/dto/Analysis';
import { resolveOwner } from '@investment/application/service/AllocationAssets';
import { AnalysisGroupEntity } from '@investment/domain/entity/AnalysisEntity';
import { IAnalysisRepository } from '@investment/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 142 FR 25: the groups of one readable owner (403 for an owner the caller cannot reach).
export class GetAnalysisGroupsUseCase implements UseCaseWithParams<
  GetAnalysisGroupsInput,
  AnalysisGroupEntity[]
> {
  constructor(@Inject('IAnalysisRepository') private readonly analysis: IAnalysisRepository) {}

  async execute(params: GetAnalysisGroupsInput): Promise<AnalysisGroupEntity[]> {
    const input = validate(GetAnalysisGroupsSchema, params);
    const owner = resolveOwner(input.accessibleOwners, input.ownerId);

    return this.analysis.findGroups(owner, input.includeArchived);
  }
}
