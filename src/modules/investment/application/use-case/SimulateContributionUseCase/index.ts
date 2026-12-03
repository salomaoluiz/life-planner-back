import { Inject } from '@nestjs/common';

import {
  SimulateContributionInput,
  SimulateContributionSchema,
} from '@investment/application/dto/Allocation';
import {
  AllocationAsset,
  resolveOwner,
  toAllocationAssets,
} from '@investment/application/service/AllocationAssets';
import { QuoteContextLoader } from '@investment/application/service/QuoteContext';
import { DEFAULT_ALLOCATION_SETTINGS } from '@investment/application/use-case/GetAllocationUseCase';
import { InvestmentAssetStatus } from '@investment/domain/enum';
import { IAllocationRepository, IInvestmentRepository } from '@investment/domain/repository';
import {
  planContribution,
  PlannedAfter,
  PlannedBlock,
  PlannerNotice,
} from '@investment/domain/service/ContributionPlanner';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

export interface ContributionBlock extends PlannedBlock {
  amountUsd?: string;
  fxRate?: string;
  unitPrice?: { asOf: null | string; currency: string; value: string };
}
export interface ContributionResult {
  after: PlannedAfter[];
  amountCents: number;
  blocks: ContributionBlock[];
  notices: PlannerNotice[];
  quotes: { asOf: Date | null; stale: boolean };
}

// Spec 139 FR 9-16: read-only; recommends at most N large blocks for an amount from the stored quotes.
export class SimulateContributionUseCase implements UseCaseWithParams<
  SimulateContributionInput,
  ContributionResult
> {
  constructor(
    @Inject('IInvestmentRepository') private readonly investment: IInvestmentRepository,
    @Inject('IAllocationRepository') private readonly allocation: IAllocationRepository,
    private readonly quotes: QuoteContextLoader,
  ) {}

  async execute(params: SimulateContributionInput): Promise<ContributionResult> {
    const input = validate(SimulateContributionSchema, params);
    const owner = resolveOwner(input.accessibleOwners, input.ownerId);
    const [rows, targets, stored] = await Promise.all([
      this.investment.findAssetsByOwners([owner], InvestmentAssetStatus.ACTIVE),
      this.allocation.findTargets(owner),
      this.allocation.findSettings(owner),
    ]);
    const context = await this.quotes.load(rows);
    const { assets, fxRate, quotes } = toAllocationAssets(rows, context);
    const settings = stored ?? DEFAULT_ALLOCATION_SETTINGS;
    // A USD asset without a rate has no BRL value: it cannot be bought from an amount in reais.
    const usable = assets.filter((asset) => asset.currency !== 'USD' || fxRate !== null);
    const plan = planContribution({
      amountCents: input.amountCents,
      assets: usable,
      maxAssets: input.maxAssets ?? settings.maxAssets,
      minBlockCents: input.minBlockCents ?? settings.minBlockCents,
      targets,
    });

    return {
      after: plan.after,
      amountCents: input.amountCents,
      blocks: plan.blocks.map((block) => withPrice(block, usable, fxRate)),
      notices: plan.notices,
      quotes,
    };
  }
}

// FR 15: the price of the asset, and for a USD asset the amount in dollars at the current rate.
function withPrice(
  block: PlannedBlock,
  assets: AllocationAsset[],
  fxRate: null | string,
): ContributionBlock {
  const asset =
    block.kind === 'ASSET' ? assets.find((item) => item.assetId === block.assetId) : undefined;

  if (!asset?.unitPrice) {
    return block;
  }
  if (asset.currency === 'USD' && fxRate !== null) {
    return {
      ...block,
      amountUsd: (block.amountCents / 100 / Number(fxRate)).toFixed(2),
      fxRate,
      unitPrice: asset.unitPrice,
    };
  }

  return { ...block, unitPrice: asset.unitPrice };
}
