import { Test } from '@nestjs/testing';

import { MaterializationGate } from '@finance/application/service/MaterializationGate';

import { EndManagedRecurrencesUseCase } from './index';

// region Mocks

const recurrenceRepositoryMock = { endManaged: jest.fn() };
const gateMock = { invalidate: jest.fn() };

// endregion Mocks

let setup: EndManagedRecurrencesUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  recurrenceRepositoryMock.endManaged.mockResolvedValue({ ended: 1, ownerIds: ['user-id'] });

  const module = await Test.createTestingModule({
    providers: [
      { provide: MaterializationGate, useValue: gateMock },
      EndManagedRecurrencesUseCase,
      { provide: 'IFinanceRecurrenceRepository', useValue: recurrenceRepositoryMock },
    ],
  }).compile();

  setup = module.get(EndManagedRecurrencesUseCase);
});

const mocks = { gate: gateMock, recurrenceRepository: recurrenceRepositoryMock };
const spies = {};

export { mocks, setup, spies };
