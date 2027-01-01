import { Test } from '@nestjs/testing';

import { FindManagedRecurrencesByTasksUseCase } from './index';

// region Mocks

const recurrenceRepositoryMock = { findManagedByTaskIds: jest.fn() };

// endregion Mocks

let setup: FindManagedRecurrencesByTasksUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  recurrenceRepositoryMock.findManagedByTaskIds.mockResolvedValue([]);

  const module = await Test.createTestingModule({
    providers: [
      FindManagedRecurrencesByTasksUseCase,
      { provide: 'IFinanceRecurrenceRepository', useValue: recurrenceRepositoryMock },
    ],
  }).compile();

  setup = module.get(FindManagedRecurrencesByTasksUseCase);
});

const mocks = { recurrenceRepository: recurrenceRepositoryMock };
const spies = {};

export { mocks, setup, spies };
