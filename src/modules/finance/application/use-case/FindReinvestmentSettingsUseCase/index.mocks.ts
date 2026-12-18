import { Test } from '@nestjs/testing';

import { FindReinvestmentSettingsUseCase } from './index';

const settingsMock = {
  accountId: 'account-1',
  categoryId: 'category-1',
  enabled: true,
  owner: 'USER',
  ownerId: 'user-1',
  updatedAt: new Date('2026-12-01T10:00:00.000Z'),
};
const settingsRepositoryMock = { findSettings: jest.fn() };
let setup: FindReinvestmentSettingsUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  settingsRepositoryMock.findSettings.mockResolvedValue(settingsMock);
  const module = await Test.createTestingModule({
    providers: [
      FindReinvestmentSettingsUseCase,
      { provide: 'IReinvestmentSettingsRepository', useValue: settingsRepositoryMock },
    ],
  }).compile();

  setup = module.get(FindReinvestmentSettingsUseCase);
});

export const mocks = { settings: settingsMock, settingsRepository: settingsRepositoryMock };
export { setup };
