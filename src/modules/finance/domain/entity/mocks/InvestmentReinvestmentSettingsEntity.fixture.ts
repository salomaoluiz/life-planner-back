import { faker } from '@faker-js/faker';

import InvestmentReinvestmentSettingsEntity from '@finance/domain/entity/InvestmentReinvestmentSettingsEntity';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

class InvestmentReinvestmentSettingsEntityFixture {
  value = {} as InvestmentReinvestmentSettingsEntity;

  constructor() {
    this.withDefault();
  }

  build() {
    const temp = { ...this.value };
    this.withDefault();
    return temp;
  }

  withDefault() {
    this.value = new InvestmentReinvestmentSettingsEntity({
      owner: OwnerType.USER,
      ownerId: faker.string.uuid(),
      updatedAt: faker.date.recent(),
    });
    return this;
  }

  withEnabled(enabled: boolean) {
    this.value = new InvestmentReinvestmentSettingsEntity({ ...this.value, enabled });
    return this;
  }

  withOwner(owner: OwnerType, ownerId: string) {
    this.value = new InvestmentReinvestmentSettingsEntity({ ...this.value, owner, ownerId });
    return this;
  }
}

export default InvestmentReinvestmentSettingsEntityFixture;
