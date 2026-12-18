import { Test } from '@nestjs/testing';

import { ReinvestmentSettingsService } from '@api/investment/v1/reinvestment-settings.service';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { GetReinvestmentSettingsUseCase } from '@finance/application/use-case/GetReinvestmentSettingsUseCase';
import { SetReinvestmentSettingsUseCase } from '@finance/application/use-case/SetReinvestmentSettingsUseCase';
import { SyncReinvestmentUseCase } from '@finance/application/use-case/SyncReinvestmentUseCase';
import { GetNotificationLocaleUseCase } from '@notification/application/use-case/GetNotificationLocaleUseCase';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { Database } from '@shared/infra/db/Database';

const userId = 'user-1';
const familyId = 'family-1';
const viewMock = {
  accountId: 'account-1',
  categoryId: 'category-1',
  enabled: true,
  owner: OwnerType.USER,
  ownerId: userId,
  preview: { amountCents: 30000, missingFxCount: 1, month: '2026-12', receivedCents: 28000 },
};
const getReinvestmentSettingsUseCaseMock = { execute: jest.fn() };
const setReinvestmentSettingsUseCaseMock = { execute: jest.fn() };
const syncReinvestmentUseCaseMock = { execute: jest.fn() };
const getNotificationLocaleUseCaseMock = { execute: jest.fn() };
const getUserFamilyAccessUseCaseMock = { execute: jest.fn() };
const runInTransaction = jest.fn(async (work: () => Promise<unknown>) => work());
let setup: ReinvestmentSettingsService;

beforeEach(async () => {
  jest.clearAllMocks();
  getReinvestmentSettingsUseCaseMock.execute.mockResolvedValue(viewMock);
  setReinvestmentSettingsUseCaseMock.execute.mockResolvedValue({
    ...viewMock,
    becameEnabled: true,
  });
  syncReinvestmentUseCaseMock.execute.mockResolvedValue(null);
  getNotificationLocaleUseCaseMock.execute.mockResolvedValue('en-US');
  getUserFamilyAccessUseCaseMock.execute.mockResolvedValue([
    { archived: true, familyId, name: 'Family' },
  ]);
  runInTransaction.mockImplementation(async (work: () => Promise<unknown>) => work());

  const module = await Test.createTestingModule({
    providers: [
      ReinvestmentSettingsService,
      { provide: GetReinvestmentSettingsUseCase, useValue: getReinvestmentSettingsUseCaseMock },
      { provide: SetReinvestmentSettingsUseCase, useValue: setReinvestmentSettingsUseCaseMock },
      { provide: SyncReinvestmentUseCase, useValue: syncReinvestmentUseCaseMock },
      { provide: GetNotificationLocaleUseCase, useValue: getNotificationLocaleUseCaseMock },
      { provide: GetUserFamilyAccessUseCase, useValue: getUserFamilyAccessUseCaseMock },
      { provide: Database, useValue: { runInTransaction } },
    ],
  }).compile();

  setup = module.get(ReinvestmentSettingsService);
});

export const mocks = {
  familyId,
  getNotificationLocaleUseCase: getNotificationLocaleUseCaseMock,
  getReinvestmentSettingsUseCase: getReinvestmentSettingsUseCaseMock,
  getUserFamilyAccessUseCase: getUserFamilyAccessUseCaseMock,
  runInTransaction,
  setReinvestmentSettingsUseCase: setReinvestmentSettingsUseCaseMock,
  syncReinvestmentUseCase: syncReinvestmentUseCaseMock,
  userId,
  view: viewMock,
};
export { setup };
