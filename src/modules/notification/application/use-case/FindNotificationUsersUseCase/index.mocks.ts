import { Test } from '@nestjs/testing';

import { FindNotificationUsersUseCase } from './index';

const preferenceRepositoryMock = { findDisabledFamilyIds: jest.fn(), findMany: jest.fn() };

let setup: FindNotificationUsersUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  const module = await Test.createTestingModule({
    providers: [
      FindNotificationUsersUseCase,
      { provide: 'INotificationPreferenceRepository', useValue: preferenceRepositoryMock },
    ],
  }).compile();

  setup = module.get(FindNotificationUsersUseCase);
});

const mocks = { preferenceRepository: preferenceRepositoryMock };

export { mocks, setup };
