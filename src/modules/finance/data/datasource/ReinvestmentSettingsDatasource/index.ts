import { Injectable } from '@nestjs/common';

import { OwnerType } from '@db/client';
import {
  IReinvestmentSettingsDatasource,
  ReinvestmentSettingsRow,
  SettingsOwnerRow,
  UpsertReinvestmentSettingsDatasourceParams,
} from '@finance/data/repository/datasource/IReinvestmentSettingsDatasource';
import { Database } from '@shared/infra/db/Database';

// Spec 165 FR 10: per-owner monthly reinvestment settings.
@Injectable()
export class ReinvestmentSettingsDatasource implements IReinvestmentSettingsDatasource {
  constructor(private readonly db: Database) {}

  async deleteByOwner(owner: OwnerType, ownerId: string): Promise<number> {
    const result = await this.db.client.investmentReinvestmentSettings.deleteMany({
      where: { owner, owner_id: ownerId },
    });

    return result.count;
  }

  async find(owner: OwnerType, ownerId: string): Promise<null | ReinvestmentSettingsRow> {
    return this.db.client.investmentReinvestmentSettings.findUnique({
      where: { owner_owner_id: { owner, owner_id: ownerId } },
    });
  }

  async findByOwners(owners: SettingsOwnerRow[]): Promise<ReinvestmentSettingsRow[]> {
    if (owners.length === 0) {
      return [];
    }

    return this.db.client.investmentReinvestmentSettings.findMany({
      where: { OR: owners.map((row) => ({ owner: row.owner, owner_id: row.owner_id })) },
    });
  }

  async upsert(
    params: UpsertReinvestmentSettingsDatasourceParams,
  ): Promise<ReinvestmentSettingsRow> {
    const { account_id, category_id, enabled, owner, owner_id } = params;

    return this.db.client.investmentReinvestmentSettings.upsert({
      create: { account_id, category_id, enabled, owner, owner_id },
      update: { account_id, category_id, enabled },
      where: { owner_owner_id: { owner, owner_id } },
    });
  }
}
