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
    targets: {
      asset_class: InvestmentAssetClass;
      max_asset_in_class_bp: null | number;
      target_bp: number;
    }[],
  ): Promise<void>;
  upsertSettings(
    owner: OwnerType,
    ownerId: string,
    settings: {
      max_asset_portfolio_bp?: null | number;
      max_assets: number;
      min_block_cents: number;
    },
  ): Promise<InvestmentContributionSettings>;
};
