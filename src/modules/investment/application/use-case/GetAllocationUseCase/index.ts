import { Inject } from '@nestjs/common';

import { GetAllocationInput, GetAllocationSchema } from '@investment/application/dto/Allocation';
import { resolveOwner, toAllocationAssets } from '@investment/application/service/AllocationAssets';
import { QuoteContextLoader } from '@investment/application/service/QuoteContext';
import { InvestmentAssetStatus } from '@investment/domain/enum';
import {
  AllocationSettings,
  IAllocationRepository,
  IInvestmentRepository,
} from '@investment/domain/repository';
import { AllocationView, buildAllocationView } from '@investment/domain/service/AllocationView';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

export const DEFAULT_ALLOCATION_SETTINGS: AllocationSettings = {
  maxAssetPortfolioBp: null,
  maxAssets: 2,
  minBlockCents: 50_000,
};

export interface AllocationResult extends AllocationView {
  ownerId: string;
  quotes: { asOf: Date | null; stale: boolean };
  settings: AllocationSettings;
}

// Spec 139 FR 1-8: target vs current per class and the score weights per asset of ONE owner, stored quotes only.
export class GetAllocationUseCase implements UseCaseWithParams<
  GetAllocationInput,
  AllocationResult
> {
  constructor(
    @Inject('IInvestmentRepository') private readonly investment: IInvestmentRepository,
    @Inject('IAllocationRepository') private readonly allocation: IAllocationRepository,
    private readonly quotes: QuoteContextLoader,
  ) {}

  async execute(params: GetAllocationInput): Promise<AllocationResult> {
    const input = validate(GetAllocationSchema, params);
    const owner = resolveOwner(input.accessibleOwners, input.ownerId);
    const [rows, targets, settings] = await Promise.all([
      this.investment.findAssetsByOwners([owner], InvestmentAssetStatus.ACTIVE),
      this.allocation.findTargets(owner),
      this.allocation.findSettings(owner),
    ]);
    const context = await this.quotes.load(rows);
    const { assets, quotes } = toAllocationAssets(rows, context);

    return {
      ...buildAllocationView({ assets, targets }),
      ownerId: owner.ownerId,
      quotes,
      settings: settings ?? DEFAULT_ALLOCATION_SETTINGS,
    };
  }
}
