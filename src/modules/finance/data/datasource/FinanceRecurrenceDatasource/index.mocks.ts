import { Test } from '@nestjs/testing';

import {
  invoiceTotalsKeysWhere,
  refreshCardInvoiceTotals,
} from '@finance/data/datasource/cardInvoiceTotals';
import { Database } from '@shared/infra/db/Database';

import { FinanceRecurrenceDatasource } from './index';

// Spec 090: the stored invoice totals have their own tests; here only the calls are checked.
jest.mock('@finance/data/datasource/cardInvoiceTotals', () => ({
  ...jest.requireActual('@finance/data/datasource/cardInvoiceTotals'),
  invoiceTotalsKeysWhere: jest.fn().mockResolvedValue([]),
  refreshCardInvoiceTotals: jest.fn().mockResolvedValue(undefined),
}));

// region Spies

const accountUpdateSpy = jest.fn();
const aggregateSpy = jest.fn();
const executeRawSpy = jest.fn();
const paymentFindFirstSpy = jest.fn();
const paymentFindManySpy = jest.fn();
const queryRawSpy = jest.fn();
const recurrenceCountSpy = jest.fn();
const recurrenceFindFirstSpy = jest.fn();
const recurrenceDeleteSpy = jest.fn();
const recurrenceCreateSpy = jest.fn();
const recurrenceFindManySpy = jest.fn();
const recurrenceFindUniqueSpy = jest.fn();
const recurrenceUpdateSpy = jest.fn();
const rowCreateManySpy = jest.fn();
const rowCreateSpy = jest.fn();
const rowDeleteManySpy = jest.fn();
const rowFindFirstSpy = jest.fn();
const rowFindManySpy = jest.fn();
const rowUpdateManySpy = jest.fn();
const rowUpdateSpy = jest.fn();
const rowFindUniqueOrThrowSpy = jest.fn();
const recTagCreateManySpy = jest.fn();
const recTagDeleteManySpy = jest.fn();
const recTagFindManySpy = jest.fn();
const tagCreateSpy = jest.fn();
const tagFindManySpy = jest.fn();
const trTagCreateManySpy = jest.fn();
const trTagDeleteManySpy = jest.fn();
const transactionSpy = jest.fn();

// endregion Spies

const clientMock = {
  $executeRaw: executeRawSpy,
  $queryRaw: queryRawSpy,
  $transaction: transactionSpy,
  financialAccount: { update: accountUpdateSpy },
  financialInvoicePayment: { findFirst: paymentFindFirstSpy, findMany: paymentFindManySpy },
  financialRecurrence: {
    count: recurrenceCountSpy,
    create: recurrenceCreateSpy,
    delete: recurrenceDeleteSpy,
    findFirst: recurrenceFindFirstSpy,
    findMany: recurrenceFindManySpy,
    findUnique: recurrenceFindUniqueSpy,
    update: recurrenceUpdateSpy,
  },
  financialRecurrenceTag: {
    createMany: recTagCreateManySpy,
    deleteMany: recTagDeleteManySpy,
    findMany: recTagFindManySpy,
  },
  financialTag: { create: tagCreateSpy, findMany: tagFindManySpy },
  financialTransaction: {
    aggregate: aggregateSpy,
    create: rowCreateSpy,
    createMany: rowCreateManySpy,
    deleteMany: rowDeleteManySpy,
    findFirst: rowFindFirstSpy,
    findMany: rowFindManySpy,
    findUniqueOrThrow: rowFindUniqueOrThrowSpy,
    update: rowUpdateSpy,
    updateMany: rowUpdateManySpy,
  },
  financialTransactionTag: { createMany: trTagCreateManySpy, deleteMany: trTagDeleteManySpy },
};

let setup: FinanceRecurrenceDatasource;

beforeEach(async () => {
  jest.clearAllMocks();
  transactionSpy.mockImplementation(async (callback: (tx: unknown) => Promise<unknown>) =>
    callback(clientMock),
  );
  paymentFindFirstSpy.mockResolvedValue(null);
  recurrenceCreateSpy.mockResolvedValue({ id: 'recurrence-1' });
  paymentFindManySpy.mockResolvedValue([]);
  rowFindManySpy.mockResolvedValue([]);
  recTagFindManySpy.mockResolvedValue([]);
  tagFindManySpy.mockResolvedValue([]);

  const module = await Test.createTestingModule({
    providers: [
      FinanceRecurrenceDatasource,
      { provide: Database, useValue: { client: clientMock } as unknown as Database },
    ],
  }).compile();

  setup = module.get(FinanceRecurrenceDatasource);
});

const sourceMock = {
  account_id: 'account-1',
  category_id: 'cat-1',
  credit_card_id: null,
  description: 'Rent',
  id: 'recurrence-1',
  owner: 'USER' as const,
  owner_id: 'owner-1',
  type: 'EXPENSE' as const,
  value: 200000,
};

const mocks = {
  accountParams: {
    account_id: 'account-1',
    category_id: 'cat-1',
    currency: 'BRL' as const,
    description: 'Rent',
    end_date: null,
    frequency_interval: 1,
    frequency_unit: 'MONTH' as const,
    last_generated_number: 1,
    next_occurrence_date: new Date('2026-11-05T00:00:00.000Z'),
    owner: 'USER' as const,
    owner_id: 'owner-1',
    rows: [{ date: new Date('2026-10-05T00:00:00.000Z'), number: 1, paid: true }],
    start_date: new Date('2026-10-05T00:00:00.000Z'),
    status: 'ACTIVE' as const,
    type: 'EXPENSE' as const,
    value: 200000,
  },
  source: sourceMock,
};
const spies = {
  accountUpdate: accountUpdateSpy,
  aggregate: aggregateSpy,
  executeRaw: executeRawSpy,
  invoiceTotalsKeysWhere: jest.mocked(invoiceTotalsKeysWhere),
  paymentFindFirst: paymentFindFirstSpy,
  paymentFindMany: paymentFindManySpy,
  queryRaw: queryRawSpy,
  recTagCreateMany: recTagCreateManySpy,
  recTagDeleteMany: recTagDeleteManySpy,
  recTagFindMany: recTagFindManySpy,
  recurrenceCount: recurrenceCountSpy,
  recurrenceCreate: recurrenceCreateSpy,
  recurrenceDelete: recurrenceDeleteSpy,
  recurrenceFindFirst: recurrenceFindFirstSpy,
  recurrenceFindMany: recurrenceFindManySpy,
  recurrenceFindUnique: recurrenceFindUniqueSpy,
  recurrenceUpdate: recurrenceUpdateSpy,
  refreshInvoiceTotals: jest.mocked(refreshCardInvoiceTotals),
  rowCreate: rowCreateSpy,
  rowCreateMany: rowCreateManySpy,
  rowDeleteMany: rowDeleteManySpy,
  rowFindFirst: rowFindFirstSpy,
  rowFindMany: rowFindManySpy,
  rowFindUniqueOrThrow: rowFindUniqueOrThrowSpy,
  rowUpdate: rowUpdateSpy,
  rowUpdateMany: rowUpdateManySpy,
  tagCreate: tagCreateSpy,
  tagFindMany: tagFindManySpy,
  transaction: transactionSpy,
  trTagCreateMany: trTagCreateManySpy,
  trTagDeleteMany: trTagDeleteManySpy,
};

export { mocks, setup, spies };
