import { Test } from '@nestjs/testing';

import { MaterializationGate } from '@finance/application/service/MaterializationGate';
import { EnsureTransactionConsistencyUseCase } from '@finance/application/use-case/EnsureTransactionConsistencyUseCase';
import RecurrenceEntityFixture from '@finance/domain/entity/mocks/RecurrenceEntity.fixture';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { SaveManagedRecurrenceUseCase } from './index';

// region Mocks

const accessibleOwners = [{ owner: OwnerType.USER, ownerId: 'user-id' }];
const seriesMock = new RecurrenceEntityFixture()
  .withFields({
    id: 'series-1',
    ownerId: 'user-id',
    routineId: 'routine-1',
    routineManaged: true,
    routineTaskId: 'task-1',
    skippedNumbers: [9],
  })
  .build();
const ensureConsistencyMock = { execute: jest.fn() };
const recurrenceRepositoryMock = {
  create: jest.fn(),
  findActiveManagedByTaskId: jest.fn(),
  findById: jest.fn(),
  findRealStats: jest.fn(),
  updateManaged: jest.fn(),
};
const tagRepositoryMock = { findTagsByIds: jest.fn() };
const gateMock = { invalidate: jest.fn() };

// endregion Mocks

let setup: SaveManagedRecurrenceUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  ensureConsistencyMock.execute.mockResolvedValue({ account: { currency: 'BRL' } });
  recurrenceRepositoryMock.create.mockResolvedValue('series-1');
  recurrenceRepositoryMock.findActiveManagedByTaskId.mockResolvedValue(undefined);
  recurrenceRepositoryMock.findById.mockResolvedValue(seriesMock);
  recurrenceRepositoryMock.findRealStats.mockResolvedValue({ highestNumber: 0, lastDate: null });
  recurrenceRepositoryMock.updateManaged.mockResolvedValue(undefined);
  tagRepositoryMock.findTagsByIds.mockResolvedValue([]);

  const module = await Test.createTestingModule({
    providers: [
      { provide: MaterializationGate, useValue: gateMock },
      SaveManagedRecurrenceUseCase,
      { provide: EnsureTransactionConsistencyUseCase, useValue: ensureConsistencyMock },
      { provide: 'IFinanceRecurrenceRepository', useValue: recurrenceRepositoryMock },
      { provide: 'IFinanceTagRepository', useValue: tagRepositoryMock },
    ],
  }).compile();

  setup = module.get(SaveManagedRecurrenceUseCase);
});

const mocks = {
  accessibleOwners,
  ensureConsistency: ensureConsistencyMock,
  gate: gateMock,
  recurrenceRepository: recurrenceRepositoryMock,
  series: seriesMock,
  tagRepository: tagRepositoryMock,
};
const spies = {};

export { mocks, setup, spies };
