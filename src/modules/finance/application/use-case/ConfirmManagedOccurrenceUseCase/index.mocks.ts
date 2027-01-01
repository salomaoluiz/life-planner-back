import { Test } from '@nestjs/testing';

import { MaterializationGate } from '@finance/application/service/MaterializationGate';
import { EnsureTransactionConsistencyUseCase } from '@finance/application/use-case/EnsureTransactionConsistencyUseCase';
import RecurrenceEntityFixture from '@finance/domain/entity/mocks/RecurrenceEntity.fixture';
import TransactionEntityFixture from '@finance/domain/entity/mocks/TransactionEntity.fixture';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { ConfirmManagedOccurrenceUseCase } from './index';

// region Mocks

const accessibleOwners = [{ owner: OwnerType.USER, ownerId: 'user-id' }];
// The open occurrence is number 4 (`firstNumber + lastGeneratedNumber`).
const seriesMock = new RecurrenceEntityFixture()
  .withFields({
    firstNumber: 3,
    id: 'series-1',
    lastGeneratedNumber: 1,
    owner: OwnerType.USER,
    ownerId: 'user-id',
    routineManaged: true,
    routineTaskId: 'task-1',
  })
  .build();
const rowMock = {
  ...new TransactionEntityFixture()
    .withId('row-1')
    .withValue(35_000)
    .withDate('2027-03-12')
    .build(),
  currency: 'BRL' as const,
};
const ensureConsistencyMock = { execute: jest.fn() };
const invoicePaymentRepositoryMock = { findByCardIds: jest.fn() };
const recurrenceRepositoryMock = {
  createOccurrence: jest.fn(),
  findActiveManagedByTaskId: jest.fn(),
  findFutureNumbers: jest.fn(),
};
const gateMock = { invalidate: jest.fn() };

// endregion Mocks

let setup: ConfirmManagedOccurrenceUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  ensureConsistencyMock.execute.mockResolvedValue({ account: {} });
  invoicePaymentRepositoryMock.findByCardIds.mockResolvedValue([]);
  recurrenceRepositoryMock.createOccurrence.mockResolvedValue(rowMock);
  recurrenceRepositoryMock.findActiveManagedByTaskId.mockResolvedValue(seriesMock);
  recurrenceRepositoryMock.findFutureNumbers.mockResolvedValue([]);

  const module = await Test.createTestingModule({
    providers: [
      { provide: MaterializationGate, useValue: gateMock },
      ConfirmManagedOccurrenceUseCase,
      { provide: EnsureTransactionConsistencyUseCase, useValue: ensureConsistencyMock },
      { provide: 'IFinanceInvoicePaymentRepository', useValue: invoicePaymentRepositoryMock },
      { provide: 'IFinanceRecurrenceRepository', useValue: recurrenceRepositoryMock },
    ],
  }).compile();

  setup = module.get(ConfirmManagedOccurrenceUseCase);
});

const mocks = {
  accessibleOwners,
  ensureConsistency: ensureConsistencyMock,
  gate: gateMock,
  invoicePayment: invoicePaymentRepositoryMock,
  recurrenceRepository: recurrenceRepositoryMock,
  row: rowMock,
  series: seriesMock,
};
const spies = {};

export { mocks, setup, spies };
