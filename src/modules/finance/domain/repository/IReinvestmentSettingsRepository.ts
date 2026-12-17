import InvestmentReinvestmentSettingsEntity from '@finance/domain/entity/InvestmentReinvestmentSettingsEntity';
import { OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export interface SaveReinvestmentSettingsRepositoryParams {
  accountId: null | string;
  categoryId: null | string;
  enabled: boolean;
  owner: OwnerType;
  ownerId: string;
}

// Spec 165 FR 10/15: per-owner monthly reinvestment settings (one row per owner; missing = off, no defaults).
export type IReinvestmentSettingsRepository = {
  // Account and family deletion; idempotent. Returns the rows deleted.
  deleteSettingsByOwner(access: Pick<OwnerAccess, 'owner' | 'ownerId'>): Promise<number>;
  findSettings(
    access: Pick<OwnerAccess, 'owner' | 'ownerId'>,
  ): Promise<InvestmentReinvestmentSettingsEntity | undefined>;
  findSettingsByOwners(owners: OwnerAccess[]): Promise<InvestmentReinvestmentSettingsEntity[]>;
  upsertSettings(
    params: SaveReinvestmentSettingsRepositoryParams,
  ): Promise<InvestmentReinvestmentSettingsEntity>;
};
