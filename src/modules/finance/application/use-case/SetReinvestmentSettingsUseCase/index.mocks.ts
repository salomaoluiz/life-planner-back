import { Test } from '@nestjs/testing';

import AccountEntity from '@finance/domain/entity/AccountEntity';
import CategoryEntity from '@finance/domain/entity/CategoryEntity';
import InvestmentReinvestmentSettingsEntity from '@finance/domain/entity/InvestmentReinvestmentSettingsEntity';
import { AccountStatus, AccountType, TransactionType } from '@finance/domain/enum';
import { REINVESTMENT_TOTALS_SOURCE } from '@finance/domain/repository';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { SetReinvestmentSettingsUseCase } from './index';

const personal = { owner: OwnerType.USER, ownerId: 'user-1' };
const family = { owner: OwnerType.FAMILY, ownerId: 'family-1' };
const archivedFamily = { archived: true, owner: OwnerType.FAMILY, ownerId: 'archived-1' };
const accessibleOwners = [personal, family, archivedFamily];
const now = new Date('2026-12-01T10:00:00.000Z');
const categoryMock = new CategoryEntity({
  allScopes: false,
  createdAt: now,
  depthLevel: 0,
  icon: 'tag',
  iconColor: '#000000',
  id: 'category-1',
  name: 'Reinvestment',
  owner: OwnerType.USER,
  ownerId: 'user-1',
  scopes: [personal],
  status: AccountStatus.ACTIVE,
  type: TransactionType.EXPENSE,
  updatedAt: now,
});
const accountMock = new AccountEntity({
  createdAt: now,
  currency: 'BRL',
  icon: 'wallet',
  id: 'account-1',
  initialBalance: 0,
  ledgerBalance: 0,
  name: 'Checking',
  owner: OwnerType.USER,
  ownerId: 'user-1',
  status: AccountStatus.ACTIVE,
  type: AccountType.CHECKING,
  updatedAt: now,
});
const settingsMock = new InvestmentReinvestmentSettingsEntity({
  accountId: 'account-1',
  categoryId: 'category-1',
  enabled: true,
  owner: OwnerType.USER,
  ownerId: 'user-1',
  updatedAt: now,
});
const settingsOffMock = new InvestmentReinvestmentSettingsEntity({
  ...settingsMock,
  enabled: false,
});

const settingsRepositoryMock = {
  findSettings: jest.fn(),
  upsertSettings: jest.fn(),
};
const categoryRepositoryMock = { findCategoryById: jest.fn() };
const accountRepositoryMock = { findAccountById: jest.fn() };
const totalsSourceMock = { getTotals: jest.fn() };
let setup: SetReinvestmentSettingsUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  settingsRepositoryMock.findSettings.mockResolvedValue(undefined);
  settingsRepositoryMock.upsertSettings.mockResolvedValue(settingsMock);
  categoryRepositoryMock.findCategoryById.mockResolvedValue(categoryMock);
  accountRepositoryMock.findAccountById.mockResolvedValue(accountMock);
  totalsSourceMock.getTotals.mockResolvedValue([
    { missingFxCount: 0, month: '2026-12', totalCents: 28000 },
  ]);

  const module = await Test.createTestingModule({
    providers: [
      SetReinvestmentSettingsUseCase,
      { provide: 'IReinvestmentSettingsRepository', useValue: settingsRepositoryMock },
      { provide: 'IFinanceCategoryRepository', useValue: categoryRepositoryMock },
      { provide: 'IFinanceAccountRepository', useValue: accountRepositoryMock },
      { provide: REINVESTMENT_TOTALS_SOURCE, useValue: totalsSourceMock },
    ],
  }).compile();

  setup = module.get(SetReinvestmentSettingsUseCase);
});

function input(overrides: Record<string, unknown> = {}) {
  return {
    accessibleOwners,
    accountId: 'account-1',
    categoryId: 'category-1',
    enabled: true,
    month: '2026-12',
    owner: OwnerType.USER,
    ownerId: 'user-1',
    userId: 'user-1',
    ...overrides,
  };
}

export const mocks = {
  accessibleOwners,
  accountMock,
  accountRepository: accountRepositoryMock,
  archivedFamily,
  categoryMock,
  categoryRepository: categoryRepositoryMock,
  family,
  input,
  personal,
  settings: settingsMock,
  settingsOff: settingsOffMock,
  settingsRepository: settingsRepositoryMock,
  totalsSource: totalsSourceMock,
};
export { setup };
