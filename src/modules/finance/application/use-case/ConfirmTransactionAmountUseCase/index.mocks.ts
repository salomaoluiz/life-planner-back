import { Test } from '@nestjs/testing';

import { ComputeCardInvoicesUseCase } from '@finance/application/use-case/ComputeCardInvoicesUseCase';
import { EnsureTransactionConsistencyUseCase } from '@finance/application/use-case/EnsureTransactionConsistencyUseCase';
import CreditCardEntityFixture from '@finance/domain/entity/mocks/CreditCardEntity.fixture';
import TransactionEntityFixture from '@finance/domain/entity/mocks/TransactionEntity.fixture';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { ConfirmTransactionAmountUseCase } from './index';

// region Mocks

const cardMock = { ...new CreditCardEntityFixture().withLimit(10_000).build(), closingDay: 10 };
const estimatedMock = {
  ...new TransactionEntityFixture().withCard(cardMock.id, '2026-10').build(),
  amountEstimated: true,
  local: {
    fxRate: '6.123400',
    fxRateSource: 'AWESOMEAPI',
    originalAmount: 3850,
    originalCurrency: 'EUR',
  },
  value: 23575,
};
const accessibleOwners = [{ owner: OwnerType.USER, ownerId: estimatedMock.ownerId }];
const confirmedMock = { ...estimatedMock, amountEstimated: false, value: 24810 };

const computeMock = { execute: jest.fn() };
const ensureConsistencyMock = { execute: jest.fn() };
const transactionRepositoryMock = {
  findTransactionScalarsById: jest.fn(),
  updateTransaction: jest.fn(),
};

// endregion Mocks

let setup: ConfirmTransactionAmountUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  computeMock.execute.mockResolvedValue([{ invoices: { projectedUsed: 0, used: 5000 } }]);
  ensureConsistencyMock.execute.mockResolvedValue({ card: cardMock });
  transactionRepositoryMock.findTransactionScalarsById.mockResolvedValue(estimatedMock);
  transactionRepositoryMock.updateTransaction.mockResolvedValue(confirmedMock);

  const module = await Test.createTestingModule({
    providers: [
      ConfirmTransactionAmountUseCase,
      { provide: ComputeCardInvoicesUseCase, useValue: computeMock },
      { provide: EnsureTransactionConsistencyUseCase, useValue: ensureConsistencyMock },
      { provide: 'IFinanceTransactionRepository', useValue: transactionRepositoryMock },
    ],
  }).compile();

  setup = module.get(ConfirmTransactionAmountUseCase);
});

const mocks = {
  accessibleOwners,
  confirmed: confirmedMock,
  estimated: estimatedMock,
  input: { accessibleOwners, id: estimatedMock.id, today: '2026-10-25', value: 24810 },
  transactionRepository: transactionRepositoryMock,
};
const spies = {};

export { mocks, setup, spies };
