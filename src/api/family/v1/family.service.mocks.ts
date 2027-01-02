import { faker } from '@faker-js/faker';
import { Test } from '@nestjs/testing';

import { PurgeActivityByOwnerUseCase } from '@activity/application/use-case/PurgeActivityByOwnerUseCase';
import { DeleteApiTokensByOwnerUseCase } from '@api-token/application/use-case/DeleteApiTokensByOwnerUseCase';
import { FAMILY_OWNED_RECORDS_CHECKS } from '@api/family/v1/family-records-checks';
import { FamilyService } from '@api/family/v1/family.service';
import { CreateFamilyUseCase } from '@family/application/use-case/CreateFamilyUseCase';
import { DeleteFamilyUseCase } from '@family/application/use-case/DeleteFamilyUseCase';
import { EnsureFamilyOwnerUseCase } from '@family/application/use-case/EnsureFamilyOwnerUseCase';
import { GetFamilyByIdUseCase } from '@family/application/use-case/GetFamilyByIdUseCase';
import { GetFamilyPendingInvitesUseCase } from '@family/application/use-case/GetFamilyPendingInvitesUseCase';
import { GetUserFamiliesUseCase } from '@family/application/use-case/GetUserFamiliesUseCase';
import { UpdateFamilyUseCase } from '@family/application/use-case/UpdateFamilyUseCase';
import { FamilyStatus } from '@family/domain/enum';
import { AddFamilyToCategoryScopesUseCase } from '@finance/application/use-case/AddFamilyToCategoryScopesUseCase';
import { AddFamilyToTagScopesUseCase } from '@finance/application/use-case/AddFamilyToTagScopesUseCase';
import { DeleteFinanceDataByOwnerUseCase } from '@finance/application/use-case/DeleteFinanceDataByOwnerUseCase';
import { GetFamilyArchiveBlockersUseCase } from '@finance/application/use-case/GetFamilyArchiveBlockersUseCase';
import { RemoveFamilyAccountFavoritesUseCase } from '@finance/application/use-case/RemoveFamilyAccountFavoritesUseCase';
import { RemoveFamilyFromCategoryScopesUseCase } from '@finance/application/use-case/RemoveFamilyFromCategoryScopesUseCase';
import { RemoveFamilyFromTagScopesUseCase } from '@finance/application/use-case/RemoveFamilyFromTagScopesUseCase';
import { RemoveFamilyNotificationsUseCase } from '@notification/application/use-case/RemoveFamilyNotificationsUseCase';
import { DeleteRoutinePointsByFamilyUseCase } from '@routine/application/use-case/DeleteRoutinePointsByFamilyUseCase';
import { DeleteRoutinesByOwnerUseCase } from '@routine/application/use-case/DeleteRoutinesByOwnerUseCase';
import { DeleteRoutineTemplatesByOwnerUseCase } from '@routine/application/use-case/DeleteRoutineTemplatesByOwnerUseCase';
import { DeleteChecklistTemplatesByOwnerUseCase } from '@travel/application/use-case/DeleteChecklistTemplatesByOwnerUseCase';
import { DeletePackingTemplatesByOwnerUseCase } from '@travel/application/use-case/DeletePackingTemplatesByOwnerUseCase';
import { DeletePlaceCategoriesByOwnerUseCase } from '@travel/application/use-case/DeletePlaceCategoriesByOwnerUseCase';
import { DeleteTripsByOwnerUseCase } from '@travel/application/use-case/DeleteTripsByOwnerUseCase';
import { TriggerTripAttachmentSweepUseCase } from '@travel/application/use-case/TriggerTripAttachmentSweepUseCase';
import { FindUserByIdUseCase } from '@user/application/use-case/FindUserByIdUseCase';

// region Mocks

const userId = faker.string.uuid();
const familyResultMock = {
  createdAt: new Date('2026-10-04T12:00:00.000Z'),
  id: faker.string.uuid(),
  name: 'Example Family',
  ownerId: userId,
  status: FamilyStatus.ACTIVE,
  updatedAt: new Date('2026-10-04T13:00:00.000Z'),
};
const familyApiMock = {
  createdAt: '2026-10-04T12:00:00.000Z',
  id: familyResultMock.id,
  name: 'Example Family',
  ownerId: userId,
  status: 'ACTIVE',
  updatedAt: '2026-10-04T13:00:00.000Z',
};

const addFamilyToCategoryScopesMock = { execute: jest.fn().mockResolvedValue(undefined) };
const addFamilyToTagScopesMock = { execute: jest.fn().mockResolvedValue(undefined) };
const removeFamilyAccountFavoritesMock = { execute: jest.fn().mockResolvedValue(undefined) };
const purgeActivityMock = { execute: jest.fn().mockResolvedValue(0) };
const deleteApiTokensMock = { execute: jest.fn().mockResolvedValue(0) };
const deleteFinanceDataMock = { execute: jest.fn().mockResolvedValue(0) };
const deleteTripsMock = { execute: jest.fn().mockResolvedValue(0) };
const deleteRoutinesMock = { execute: jest.fn().mockResolvedValue(0) };
const deleteRoutinePointsMock = { execute: jest.fn().mockResolvedValue(undefined) };
const deleteRoutineTemplatesMock = { execute: jest.fn().mockResolvedValue(0) };
const deletePlaceCategoriesMock = { execute: jest.fn().mockResolvedValue(0) };
const deleteChecklistTemplatesMock = { execute: jest.fn().mockResolvedValue(0) };
const deletePackingTemplatesMock = { execute: jest.fn().mockResolvedValue(0) };
const removeFamilyNotificationsMock = { execute: jest.fn().mockResolvedValue(undefined) };
const removeFamilyFromTagScopesMock = { execute: jest.fn().mockResolvedValue(undefined) };
const removeFamilyFromCategoryScopesMock = { execute: jest.fn().mockResolvedValue(undefined) };
const createFamilyUseCaseMock = { execute: jest.fn().mockResolvedValue(familyResultMock) };
const deleteFamilyUseCaseMock = { execute: jest.fn().mockResolvedValue(undefined) };
const ensureFamilyOwnerUseCaseMock = { execute: jest.fn().mockResolvedValue(familyResultMock) };
const findUserByIdUseCaseMock = {
  execute: jest
    .fn()
    .mockResolvedValue({ email: 'test@example.com', id: userId, name: 'Test User' }),
};
const noBlockers = {
  counts: { installmentPlans: 0, invoices: 0, recurrences: 0, unpaidTransactions: 0 },
  installmentPlans: [],
  invoices: [],
  recurrences: [],
  unpaidTransactions: [],
};
const getFamilyArchiveBlockersUseCaseMock = { execute: jest.fn().mockResolvedValue(noBlockers) };
const getFamilyPendingInvitesUseCaseMock = { execute: jest.fn().mockResolvedValue([]) };
const getFamilyByIdUseCaseMock = { execute: jest.fn().mockResolvedValue(familyResultMock) };
const getUserFamiliesUseCaseMock = { execute: jest.fn().mockResolvedValue([familyResultMock]) };
const updateFamilyUseCaseMock = { execute: jest.fn().mockResolvedValue(familyResultMock) };
const recordsCheckMock = { execute: jest.fn().mockResolvedValue(false) };

// endregion Mocks

let setup: FamilyService;

beforeEach(async () => {
  jest.clearAllMocks();
  recordsCheckMock.execute.mockResolvedValue(false);
  getFamilyArchiveBlockersUseCaseMock.execute.mockResolvedValue(noBlockers);
  getFamilyPendingInvitesUseCaseMock.execute.mockResolvedValue([]);
  ensureFamilyOwnerUseCaseMock.execute.mockResolvedValue(familyResultMock);

  const module = await Test.createTestingModule({
    providers: [
      FamilyService,
      { provide: AddFamilyToCategoryScopesUseCase, useValue: addFamilyToCategoryScopesMock },
      { provide: AddFamilyToTagScopesUseCase, useValue: addFamilyToTagScopesMock },
      {
        provide: RemoveFamilyAccountFavoritesUseCase,
        useValue: removeFamilyAccountFavoritesMock,
      },
      { provide: RemoveFamilyFromTagScopesUseCase, useValue: removeFamilyFromTagScopesMock },
      { provide: PurgeActivityByOwnerUseCase, useValue: purgeActivityMock },
      { provide: DeleteApiTokensByOwnerUseCase, useValue: deleteApiTokensMock },
      { provide: DeleteFinanceDataByOwnerUseCase, useValue: deleteFinanceDataMock },
      { provide: DeleteTripsByOwnerUseCase, useValue: deleteTripsMock },
      { provide: DeleteRoutinesByOwnerUseCase, useValue: deleteRoutinesMock },
      { provide: DeleteRoutinePointsByFamilyUseCase, useValue: deleteRoutinePointsMock },
      { provide: DeleteRoutineTemplatesByOwnerUseCase, useValue: deleteRoutineTemplatesMock },
      { provide: TriggerTripAttachmentSweepUseCase, useValue: { execute: jest.fn() } },
      { provide: DeletePlaceCategoriesByOwnerUseCase, useValue: deletePlaceCategoriesMock },
      { provide: DeleteChecklistTemplatesByOwnerUseCase, useValue: deleteChecklistTemplatesMock },
      { provide: DeletePackingTemplatesByOwnerUseCase, useValue: deletePackingTemplatesMock },
      { provide: RemoveFamilyNotificationsUseCase, useValue: removeFamilyNotificationsMock },
      {
        provide: RemoveFamilyFromCategoryScopesUseCase,
        useValue: removeFamilyFromCategoryScopesMock,
      },
      { provide: CreateFamilyUseCase, useValue: createFamilyUseCaseMock },
      { provide: DeleteFamilyUseCase, useValue: deleteFamilyUseCaseMock },
      { provide: EnsureFamilyOwnerUseCase, useValue: ensureFamilyOwnerUseCaseMock },
      { provide: FindUserByIdUseCase, useValue: findUserByIdUseCaseMock },
      { provide: GetFamilyArchiveBlockersUseCase, useValue: getFamilyArchiveBlockersUseCaseMock },
      { provide: GetFamilyByIdUseCase, useValue: getFamilyByIdUseCaseMock },
      { provide: GetFamilyPendingInvitesUseCase, useValue: getFamilyPendingInvitesUseCaseMock },
      { provide: GetUserFamiliesUseCase, useValue: getUserFamiliesUseCaseMock },
      { provide: UpdateFamilyUseCase, useValue: updateFamilyUseCaseMock },
      { provide: FAMILY_OWNED_RECORDS_CHECKS, useValue: [recordsCheckMock] },
    ],
  }).compile();

  setup = module.get<FamilyService>(FamilyService);
});

const mocks = {
  addFamilyToCategoryScopes: addFamilyToCategoryScopesMock,
  addFamilyToTagScopes: addFamilyToTagScopesMock,
  createFamilyUseCase: createFamilyUseCaseMock,
  deleteApiTokens: deleteApiTokensMock,
  deleteChecklistTemplates: deleteChecklistTemplatesMock,
  deleteFamilyUseCase: deleteFamilyUseCaseMock,
  deleteFinanceData: deleteFinanceDataMock,
  deletePackingTemplates: deletePackingTemplatesMock,
  deletePlaceCategories: deletePlaceCategoriesMock,
  deleteRoutinePoints: deleteRoutinePointsMock,
  deleteRoutines: deleteRoutinesMock,
  deleteRoutineTemplates: deleteRoutineTemplatesMock,
  deleteTrips: deleteTripsMock,
  ensureFamilyOwnerUseCase: ensureFamilyOwnerUseCaseMock,
  familyApi: familyApiMock,
  familyId: familyResultMock.id,
  familyResult: familyResultMock,
  findUserByIdUseCase: findUserByIdUseCaseMock,
  getFamilyArchiveBlockersUseCase: getFamilyArchiveBlockersUseCaseMock,
  getFamilyByIdUseCase: getFamilyByIdUseCaseMock,
  getFamilyPendingInvitesUseCase: getFamilyPendingInvitesUseCaseMock,
  getUserFamiliesUseCase: getUserFamiliesUseCaseMock,
  noBlockers,
  purgeActivity: purgeActivityMock,
  recordsCheck: recordsCheckMock,
  removeFamilyAccountFavorites: removeFamilyAccountFavoritesMock,
  removeFamilyFromCategoryScopes: removeFamilyFromCategoryScopesMock,
  removeFamilyFromTagScopes: removeFamilyFromTagScopesMock,
  removeFamilyNotifications: removeFamilyNotificationsMock,
  updateFamilyUseCase: updateFamilyUseCaseMock,
  userId,
};
const spies = {};

export { mocks, setup, spies };
