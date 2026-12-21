import { faker } from '@faker-js/faker';
import { Test } from '@nestjs/testing';

import { AccountService } from '@api/finance/v1/account.service';
import { FinanceAccessService } from '@api/finance/v1/finance-access.service';
import { AdjustAccountBalanceUseCase } from '@finance/application/use-case/AdjustAccountBalanceUseCase';
import { CreateAccountUseCase } from '@finance/application/use-case/CreateAccountUseCase';
import { DeleteAccountUseCase } from '@finance/application/use-case/DeleteAccountUseCase';
import { GetAccountFavoriteUseCase } from '@finance/application/use-case/GetAccountFavoriteUseCase';
import { GetAccountsUseCase } from '@finance/application/use-case/GetAccountsUseCase';
import { GetDailyBalancesUseCase } from '@finance/application/use-case/GetDailyBalancesUseCase';
import { GetInboxProjectionUseCase } from '@finance/application/use-case/GetInboxProjectionUseCase';
import { MaterializeRecurrencesUseCase } from '@finance/application/use-case/MaterializeRecurrencesUseCase';
import { UpdateAccountUseCase } from '@finance/application/use-case/UpdateAccountUseCase';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// region Mocks

const userId = faker.string.uuid();
const accessibleOwners = [{ owner: OwnerType.USER, ownerId: userId }];
const accountResultMock = {
  createdAt: new Date('2026-10-04T12:00:00.000Z'),
  icon: 'bank',
  id: faker.string.uuid(),
  initialBalance: 100000,
  ledgerBalance: 152075,
  name: 'Checking',
  owner: OwnerType.USER,
  ownerId: userId,
  status: 'ACTIVE',
  type: 'BROKERAGE',
  updatedAt: new Date('2026-10-04T13:00:00.000Z'),
};
const withBalancesMock = { account: accountResultMock, balance: 150000, projectedBalance: 152075 };
const accountApiMock = {
  archivedAt: null,
  balance: 150000,
  createdAt: '2026-10-04T12:00:00.000Z',
  icon: 'bank',
  id: accountResultMock.id,
  initialBalance: 100000,
  isFavorite: false,
  name: 'Checking',
  owner: 'USER',
  ownerId: userId,
  projectedBalance: 152075,
  status: 'ACTIVE',
  type: 'BROKERAGE',
  updatedAt: '2026-10-04T13:00:00.000Z',
};

const adjustAccountBalanceUseCaseMock = { execute: jest.fn().mockResolvedValue(withBalancesMock) };
const createAccountUseCaseMock = { execute: jest.fn().mockResolvedValue(withBalancesMock) };
const deleteAccountUseCaseMock = { execute: jest.fn().mockResolvedValue(undefined) };
const financeAccessServiceMock = { resolve: jest.fn().mockResolvedValue(accessibleOwners) };
const getAccountFavoriteUseCaseMock = { execute: jest.fn().mockResolvedValue(undefined) };
const getAccountsUseCaseMock = { execute: jest.fn().mockResolvedValue([withBalancesMock]) };
const dailyResultMock = {
  accounts: [accountResultMock],
  days: [
    {
      accounts: [{ accountId: accountResultMock.id, balance: 5 }],
      cardsDue: 0,
      date: '2026-11-01',
      projected: false,
      total: 5,
    },
  ],
  month: '2026-11',
};
const getInboxProjectionUseCaseMock = { execute: jest.fn().mockResolvedValue([]) };
const getDailyBalancesUseCaseMock = { execute: jest.fn().mockResolvedValue(dailyResultMock) };
const updateAccountUseCaseMock = { execute: jest.fn().mockResolvedValue(withBalancesMock) };

const materializeRecurrencesUseCaseMock = { execute: jest.fn().mockResolvedValue(undefined) };

// endregion Mocks

let setup: AccountService;

beforeEach(async () => {
  jest.clearAllMocks();
  getAccountFavoriteUseCaseMock.execute.mockResolvedValue(undefined);

  const module = await Test.createTestingModule({
    providers: [
      AccountService,
      { provide: AdjustAccountBalanceUseCase, useValue: adjustAccountBalanceUseCaseMock },
      { provide: CreateAccountUseCase, useValue: createAccountUseCaseMock },
      { provide: DeleteAccountUseCase, useValue: deleteAccountUseCaseMock },
      { provide: FinanceAccessService, useValue: financeAccessServiceMock },
      { provide: GetAccountFavoriteUseCase, useValue: getAccountFavoriteUseCaseMock },
      { provide: GetAccountsUseCase, useValue: getAccountsUseCaseMock },
      { provide: GetDailyBalancesUseCase, useValue: getDailyBalancesUseCaseMock },
      { provide: GetInboxProjectionUseCase, useValue: getInboxProjectionUseCaseMock },
      { provide: UpdateAccountUseCase, useValue: updateAccountUseCaseMock },
      { provide: MaterializeRecurrencesUseCase, useValue: materializeRecurrencesUseCaseMock },
    ],
  }).compile();

  setup = module.get(AccountService);
});

const mocks = {
  accessibleOwners,
  accountApi: accountApiMock,
  adjustAccountBalanceUseCase: adjustAccountBalanceUseCaseMock,
  createAccountUseCase: createAccountUseCaseMock,
  dailyResult: dailyResultMock,
  deleteAccountUseCase: deleteAccountUseCaseMock,
  financeAccessService: financeAccessServiceMock,
  getAccountFavoriteUseCase: getAccountFavoriteUseCaseMock,
  getAccountsUseCase: getAccountsUseCaseMock,
  getDailyBalancesUseCase: getDailyBalancesUseCaseMock,
  getInboxProjectionUseCase: getInboxProjectionUseCaseMock,
  materializeRecurrencesUseCase: materializeRecurrencesUseCaseMock,
  updateAccountUseCase: updateAccountUseCaseMock,
  userId,
  withBalances: withBalancesMock,
};
const spies = {};

export { mocks, setup, spies };
