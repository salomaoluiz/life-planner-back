import { Injectable } from '@nestjs/common';

import {
  InvestmentAllocationTarget,
  InvestmentAssetClass,
  InvestmentContributionSettings,
  OwnerType,
} from '@db/client';
import { IAllocationDatasource } from '@investment/data/repository/datasource/IAllocationDatasource';
import { Database } from '@shared/infra/db/Database';

@Injectable()
export class AllocationDatasource implements IAllocationDatasource {
  constructor(private readonly db: Database) {}

  async deleteByOwner(owner: OwnerType, ownerId: string): Promise<void> {
    await this.db.client.$transaction([
      this.db.client.investmentAllocationTarget.deleteMany({ where: { owner, owner_id: ownerId } }),
      this.db.client.investmentContributionSettings.deleteMany({
        where: { owner, owner_id: ownerId },
      }),
    ]);
  }

  async findSettings(
    owner: OwnerType,
    ownerId: string,
  ): Promise<InvestmentContributionSettings | null> {
    return this.db.client.investmentContributionSettings.findUnique({
      where: { owner_owner_id: { owner, owner_id: ownerId } },
    });
  }

  async findTargets(owner: OwnerType, ownerId: string): Promise<InvestmentAllocationTarget[]> {
    return this.db.client.investmentAllocationTarget.findMany({
      where: { owner, owner_id: ownerId },
    });
  }

  async replaceTargets(
    owner: OwnerType,
    ownerId: string,
    targets: {
      asset_class: InvestmentAssetClass;
      max_asset_in_class_bp: null | number;
      target_bp: number;
    }[],
  ): Promise<void> {
    await this.db.client.$transaction([
      this.db.client.investmentAllocationTarget.deleteMany({ where: { owner, owner_id: ownerId } }),
      this.db.client.investmentAllocationTarget.createMany({
        data: targets.map((target) => ({ ...target, owner, owner_id: ownerId })),
      }),
    ]);
  }

  async upsertSettings(
    owner: OwnerType,
    ownerId: string,
    settings: {
      max_asset_portfolio_bp?: null | number;
      max_assets: number;
      min_block_cents: number;
    },
  ): Promise<InvestmentContributionSettings> {
    return this.db.client.investmentContributionSettings.upsert({
      create: { ...settings, owner, owner_id: ownerId },
      update: settings,
      where: { owner_owner_id: { owner, owner_id: ownerId } },
    });
  }
}
