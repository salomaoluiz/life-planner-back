import { Test } from '@nestjs/testing';

import { MaterializationGate } from '@finance/application/service/MaterializationGate';
import RecurrenceEntityFixture from '@finance/domain/entity/mocks/RecurrenceEntity.fixture';

import { SyncManagedRecurrenceUseCase } from './index';

// region Mocks

const seriesMock = new RecurrenceEntityFixture()
  .withFields({ id: 'series-1', ownerId: 'user-id', routineManaged: true, skippedNumbers: [7] })
  .build();
const recurrenceRepositoryMock = {
  findActiveManagedByTaskId: jest.fn(),
  findRealStats: jest.fn(),
  updateManaged: jest.fn(),
};
const gateMock = { invalidate: jest.fn() };

// endregion Mocks

let setup: SyncManagedRecurrenceUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  recurrenceRepositoryMock.findActiveManagedByTaskId.mockResolvedValue(seriesMock);
  recurrenceRepositoryMock.findRealStats.mockResolvedValue({
    highestNumber: 2,
    lastDate: '2027-03-12',
  });
  recurrenceRepositoryMock.updateManaged.mockResolvedValue(undefined);

  const module = await Test.createTestingModule({
    providers: [
      { provide: MaterializationGate, useValue: gateMock },
      SyncManagedRecurrenceUseCase,
      { provide: 'IFinanceRecurrenceRepository', useValue: recurrenceRepositoryMock },
    ],
  }).compile();

  setup = module.get(SyncManagedRecurrenceUseCase);
});

const mocks = {
  gate: gateMock,
  recurrenceRepository: recurrenceRepositoryMock,
  series: seriesMock,
};
const spies = {};

export { mocks, setup, spies };
