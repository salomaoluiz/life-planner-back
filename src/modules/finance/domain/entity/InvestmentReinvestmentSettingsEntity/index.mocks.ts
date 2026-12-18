import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import InvestmentReinvestmentSettingsEntity from './index';

// region Mocks

const paramsMock: InvestmentReinvestmentSettingsEntity = {
  accountId: 'account-uuid-1',
  categoryId: 'category-uuid-1',
  enabled: true,
  owner: OwnerType.USER,
  ownerId: 'owner-uuid-1',
  updatedAt: new Date('2026-12-10T12:00:00.000Z'),
};

// endregion Mocks

function setup(
  params: ConstructorParameters<typeof InvestmentReinvestmentSettingsEntity>[0] = paramsMock,
) {
  return new InvestmentReinvestmentSettingsEntity(params);
}

const mocks = { params: paramsMock };
const spies = {};

export { mocks, setup, spies };
