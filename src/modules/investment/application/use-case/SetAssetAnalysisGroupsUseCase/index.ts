import { Inject } from '@nestjs/common';

import {
  SetAssetAnalysisGroupsInput,
  SetAssetAnalysisGroupsSchema,
} from '@investment/application/dto/Analysis';
import { loadReadableAsset, matrixRefusal } from '@investment/application/service/AnalysisAccess';
import { ensureOwnerWritable } from '@investment/application/service/OwnerWritable';
import { AnalysisGroupEntity } from '@investment/domain/entity/AnalysisEntity';
import { IAnalysisRepository, IInvestmentRepository } from '@investment/domain/repository';
import {
  isAllowedForClass,
  MATRIX_GROUP_NOT_ALLOWED,
} from '@investment/domain/service/AnalysisGroupRules';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 142 FR 8: replaces the groups of an asset; each must be a non-archived group of its owner that includes the
// class of the asset (422 MATRIX_GROUP_NOT_ALLOWED otherwise).
export class SetAssetAnalysisGroupsUseCase implements UseCaseWithParams<
  SetAssetAnalysisGroupsInput,
  AnalysisGroupEntity[]
> {
  constructor(
    @Inject('IInvestmentRepository') private readonly investment: IInvestmentRepository,
    @Inject('IAnalysisRepository') private readonly analysis: IAnalysisRepository,
  ) {}

  async execute(params: SetAssetAnalysisGroupsInput): Promise<AnalysisGroupEntity[]> {
    const input = validate(SetAssetAnalysisGroupsSchema, params);
    const asset = await loadReadableAsset(this.investment, input.accessibleOwners, input.id);

    ensureOwnerWritable(input.accessibleOwners, asset);

    const groupIds = [...new Set(input.groupIds)];
    const allowed = new Set(
      (await this.analysis.findGroups(asset, false))
        .filter((group) => isAllowedForClass(group, asset.assetClass))
        .map((group) => group.id),
    );

    if (groupIds.some((id) => !allowed.has(id))) {
      throw matrixRefusal(MATRIX_GROUP_NOT_ALLOWED, 'A group is not valid for this asset');
    }

    await this.analysis.replaceAssetGroups(asset.id, groupIds);

    return this.analysis.findAssetGroups(asset.id);
  }
}
