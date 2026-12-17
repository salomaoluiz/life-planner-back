import { Test } from '@nestjs/testing';

import InvestmentReinvestmentSettingsEntity from '@finance/domain/entity/InvestmentReinvestmentSettingsEntity';
import { REINVESTMENT_TOTALS_SOURCE } from '@finance/domain/repository';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { GetReinvestmentSettingsUseCase } from './index';

const personal = { owner: OwnerType.USER, ownerId: 'user-1' };
const family = { archived: true, owner: OwnerType.FAMILY, ownerId: 'family-1' };
const accessibleOwners = [personal, family];
const settingsMock = new InvestmentReinvestmentSettingsEntity({
  accountId: 'account-1',
  categoryId: 'category-1',
  enabled: true,
  owner: OwnerType.USER,
  ownerId: 'user-1',
  updatedAt: new Date('2026-12-01T10:00:00.000Z'),
});
const settingsRepositoryMock = { findSettings: jest.fn() };
const totalsSourceMock = { getTotals: jest.fn() };
let setup: GetReinvestmentSettingsUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  settingsRepositoryMock.findSettings.mockResolvedValue(settingsMock);
  totalsSourceMock.getTotals.mockResolvedValue([
    { missingFxCount: 1, month: '2026-12', totalCents: 28000 },
  ]);
  const module = await Test.createTestingModule({
    providers: [
      GetReinvestmentSettingsUseCase,
      { provide: 'IReinvestmentSettingsRepository', useValue: settingsRepositoryMock },
      { provide: REINVESTMENT_TOTALS_SOURCE, useValue: totalsSourceMock },
    ],
  }).compile();

  setup = module.get(GetReinvestmentSettingsUseCase);
});

export const mocks = {
  accessibleOwners,
  family,
  personal,
  settings: settingsMock,
  settingsRepository: settingsRepositoryMock,
  totalsSource: totalsSourceMock,
};
export { setup };
