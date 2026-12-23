import { Inject } from '@nestjs/common';

import {
  SetContributionSettingsInput,
  SetContributionSettingsSchema,
} from '@investment/application/dto/Allocation';
import { resolveOwner } from '@investment/application/service/AllocationAssets';
import { ensureOwnerWritable } from '@investment/application/service/OwnerWritable';
import { AllocationSettings, IAllocationRepository } from '@investment/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 139 FR 17: the simulator settings are remembered per owner.
export class SetContributionSettingsUseCase implements UseCaseWithParams<
  SetContributionSettingsInput,
  AllocationSettings
> {
  constructor(
    @Inject('IAllocationRepository') private readonly allocation: IAllocationRepository,
  ) {}

  async execute(params: SetContributionSettingsInput): Promise<AllocationSettings> {
    const input = validate(SetContributionSettingsSchema, params);
    const owner = resolveOwner(input.accessibleOwners, input.ownerId);

    ensureOwnerWritable(input.accessibleOwners, owner);

    return this.allocation.upsertSettings(owner, {
      maxAssetPortfolioBp: input.maxAssetPortfolioBp,
      maxAssets: input.maxAssets,
      minBlockCents: input.minBlockCents,
    });
  }
}
