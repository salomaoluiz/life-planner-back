import { Test } from '@nestjs/testing';

import { MaterializationGate } from '@finance/application/service/MaterializationGate';
import { ResolveCardRowsPaidUseCase } from '@finance/application/use-case/ResolveCardRowsPaidUseCase';
import TransactionEntityFixture from '@finance/domain/entity/mocks/TransactionEntity.fixture';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { DeleteManagedOccurrenceRowUseCase } from './index';

// region Mocks

const accessibleOwners = [{ owner: OwnerType.USER, ownerId: 'user-id' }];
const rowMock = new TransactionEntityFixture()
  .withId('row-1')
  .withOwner(OwnerType.USER)
  .withOwnerId('user-id')
  .withPaid(false)
  .build();
const resolveMock = { execute: jest.fn() };
const transactionRepositoryMock = { deleteTransaction: jest.fn(), findTransactionById: jest.fn() };
const gateMock = { invalidate: jest.fn() };

// endregion Mocks

let setup: DeleteManagedOccurrenceRowUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  resolveMock.execute.mockImplementation(async ({ transactions }) => transactions);
  transactionRepositoryMock.deleteTransaction.mockResolvedValue(undefined);
  transactionRepositoryMock.findTransactionById.mockResolvedValue(rowMock);

  const module = await Test.createTestingModule({
    providers: [
      { provide: MaterializationGate, useValue: gateMock },
      DeleteManagedOccurrenceRowUseCase,
      { provide: ResolveCardRowsPaidUseCase, useValue: resolveMock },
      { provide: 'IFinanceTransactionRepository', useValue: transactionRepositoryMock },
    ],
  }).compile();

  setup = module.get(DeleteManagedOccurrenceRowUseCase);
});

const mocks = {
  accessibleOwners,
  gate: gateMock,
  resolve: resolveMock,
  row: rowMock,
  transactionRepository: transactionRepositoryMock,
};
const spies = {};

export { mocks, setup, spies };
