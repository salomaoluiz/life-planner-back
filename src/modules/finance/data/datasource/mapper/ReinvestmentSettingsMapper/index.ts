import { ReinvestmentSettingsRow } from '@finance/data/repository/datasource/IReinvestmentSettingsDatasource';
import InvestmentReinvestmentSettingsEntity from '@finance/domain/entity/InvestmentReinvestmentSettingsEntity';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// Spec 165: snake_case settings row -> entity.
export class ReinvestmentSettingsMapper {
  static toDomain(raw: ReinvestmentSettingsRow): InvestmentReinvestmentSettingsEntity {
    return new InvestmentReinvestmentSettingsEntity({
      accountId: raw.account_id,
      categoryId: raw.category_id,
      enabled: raw.enabled,
      owner: OwnerType[raw.owner as keyof typeof OwnerType],
      ownerId: raw.owner_id,
      updatedAt: raw.updated_at,
    });
  }
}
