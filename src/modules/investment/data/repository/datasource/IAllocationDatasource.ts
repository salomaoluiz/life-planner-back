import {
  InvestmentAllocationTarget,
  InvestmentAssetClass,
  InvestmentContributionSettings,
  OwnerType,
} from '@db/client';

export type IAllocationDatasource = {
  deleteByOwner(owner: OwnerType, ownerId: string): Promise<void>;
  findSettings(owner: OwnerType, ownerId: string): Promise<InvestmentContributionSettings | null>;
  findTargets(owner: OwnerType, ownerId: string): Promise<InvestmentAllocationTarget[]>;
  replaceTargets(
    owner: OwnerType,
    ownerId: string,
    targets: { asset_class: InvestmentAssetClass; target_bp: number }[],
  ): Promise<void>;
  upsertSettings(
    owner: OwnerType,
    ownerId: string,
    settings: { max_assets: number; min_block_cents: number },
  ): Promise<InvestmentContributionSettings>;
};
