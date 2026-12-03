import { Inject, Injectable } from '@nestjs/common';

import { IAllocationDatasource } from '@investment/data/repository/datasource/IAllocationDatasource';
import { OwnerAccess } from '@investment/domain/entity/OwnerAccess';
import { InvestmentAssetClass } from '@investment/domain/enum';
import { AllocationSettings, IAllocationRepository } from '@investment/domain/repository';
import { AllocationTarget } from '@investment/domain/service/AllocationView';

type Access = Pick<OwnerAccess, 'owner' | 'ownerId'>;

function toSettings(row: { max_assets: number; min_block_cents: bigint }): AllocationSettings {
  return { maxAssets: row.max_assets, minBlockCents: Number(row.min_block_cents) };
}

@Injectable()
export class AllocationRepository implements IAllocationRepository {
  constructor(
    @Inject('IAllocationDatasource')
    private readonly datasource: IAllocationDatasource,
  ) {}

  async deleteByOwner(access: Access): Promise<void> {
    await this.datasource.deleteByOwner(access.owner, access.ownerId);
  }

  async findSettings(access: Access): Promise<AllocationSettings | undefined> {
    const row = await this.datasource.findSettings(access.owner, access.ownerId);
    return row ? toSettings(row) : undefined;
  }

  async findTargets(access: Access): Promise<AllocationTarget[]> {
    const rows = await this.datasource.findTargets(access.owner, access.ownerId);
    return rows.map((row) => ({
      assetClass: InvestmentAssetClass[row.asset_class],
      targetBp: row.target_bp,
    }));
  }

  async replaceTargets(access: Access, targets: AllocationTarget[]): Promise<void> {
    await this.datasource.replaceTargets(
      access.owner,
      access.ownerId,
      targets.map((target) => ({ asset_class: target.assetClass, target_bp: target.targetBp })),
    );
  }

  async upsertSettings(access: Access, settings: AllocationSettings): Promise<AllocationSettings> {
    return toSettings(
      await this.datasource.upsertSettings(access.owner, access.ownerId, {
        max_assets: settings.maxAssets,
        min_block_cents: settings.minBlockCents,
      }),
    );
  }
}
