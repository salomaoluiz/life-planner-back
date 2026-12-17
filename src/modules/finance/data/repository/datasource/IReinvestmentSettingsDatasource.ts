import { InvestmentReinvestmentSettings, OwnerType } from '@db/client';

export type ReinvestmentSettingsRow = InvestmentReinvestmentSettings;
export interface SettingsOwnerRow {
  owner: OwnerType;
  owner_id: string;
}
export interface UpsertReinvestmentSettingsDatasourceParams {
  account_id: null | string;
  category_id: null | string;
  enabled: boolean;
  owner: OwnerType;
  owner_id: string;
}

// Spec 165 FR 10: one settings row per owner (`investment_reinvestment_settings`, PK owner + owner_id).
export interface IReinvestmentSettingsDatasource {
  deleteByOwner(owner: OwnerType, ownerId: string): Promise<number>;
  find(owner: OwnerType, ownerId: string): Promise<null | ReinvestmentSettingsRow>;
  findByOwners(owners: SettingsOwnerRow[]): Promise<ReinvestmentSettingsRow[]>;
  upsert(params: UpsertReinvestmentSettingsDatasourceParams): Promise<ReinvestmentSettingsRow>;
}
