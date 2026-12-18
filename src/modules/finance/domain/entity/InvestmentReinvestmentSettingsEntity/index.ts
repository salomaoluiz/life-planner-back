import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

interface IInvestmentReinvestmentSettingsEntity {
  accountId?: null | string;
  categoryId?: null | string;
  enabled?: boolean;
  owner: OwnerType;
  ownerId: string;
  updatedAt: Date;
}

// Spec 165 FR 10: settings of the monthly reinvestment item of one owner. A missing row means off, no defaults.
class InvestmentReinvestmentSettingsEntity {
  accountId: null | string;
  categoryId: null | string;
  enabled: boolean;
  owner: OwnerType;
  ownerId: string;
  updatedAt: Date;

  constructor(params: IInvestmentReinvestmentSettingsEntity) {
    this.accountId = params.accountId ?? null;
    this.categoryId = params.categoryId ?? null;
    this.enabled = params.enabled ?? false;
    this.owner = params.owner;
    this.ownerId = params.ownerId;
    this.updatedAt = params.updatedAt;
  }
}

export default InvestmentReinvestmentSettingsEntity;
