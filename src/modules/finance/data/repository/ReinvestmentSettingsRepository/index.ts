import { Inject, Injectable } from '@nestjs/common';

import { ReinvestmentSettingsMapper } from '@finance/data/datasource/mapper/ReinvestmentSettingsMapper';
import { IReinvestmentSettingsDatasource } from '@finance/data/repository/datasource/IReinvestmentSettingsDatasource';
import InvestmentReinvestmentSettingsEntity from '@finance/domain/entity/InvestmentReinvestmentSettingsEntity';
import { OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import {
  IReinvestmentSettingsRepository,
  SaveReinvestmentSettingsRepositoryParams,
} from '@finance/domain/repository';

function toOwnerRow(access: Pick<OwnerAccess, 'owner' | 'ownerId'>) {
  return { owner: access.owner, owner_id: access.ownerId };
}

@Injectable()
export class ReinvestmentSettingsRepository implements IReinvestmentSettingsRepository {
  constructor(
    @Inject('IReinvestmentSettingsDatasource')
    private readonly datasource: IReinvestmentSettingsDatasource,
  ) {}

  async deleteSettingsByOwner(access: Pick<OwnerAccess, 'owner' | 'ownerId'>): Promise<number> {
    return this.datasource.deleteByOwner(access.owner, access.ownerId);
  }

  async findSettings(
    access: Pick<OwnerAccess, 'owner' | 'ownerId'>,
  ): Promise<InvestmentReinvestmentSettingsEntity | undefined> {
    const row = await this.datasource.find(access.owner, access.ownerId);

    return row ? ReinvestmentSettingsMapper.toDomain(row) : undefined;
  }

  async findSettingsByOwners(
    owners: OwnerAccess[],
  ): Promise<InvestmentReinvestmentSettingsEntity[]> {
    const rows = await this.datasource.findByOwners(owners.map(toOwnerRow));

    return rows.map((row) => ReinvestmentSettingsMapper.toDomain(row));
  }

  async upsertSettings(
    params: SaveReinvestmentSettingsRepositoryParams,
  ): Promise<InvestmentReinvestmentSettingsEntity> {
    const row = await this.datasource.upsert({
      account_id: params.accountId,
      category_id: params.categoryId,
      enabled: params.enabled,
      owner: params.owner,
      owner_id: params.ownerId,
    });

    return ReinvestmentSettingsMapper.toDomain(row);
  }
}
