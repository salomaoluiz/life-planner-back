import { faker } from '@faker-js/faker';
import { Test } from '@nestjs/testing';

import {
  invoiceTotalsKeysWhere,
  refreshCardInvoiceTotals,
} from '@finance/data/datasource/cardInvoiceTotals';
import { FinancialTransactionWithRelations } from '@finance/data/repository/datasource/IFinanceTransactionDatasource';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { Database } from '@shared/infra/db/Database';

import { FinanceTransactionDatasource } from './index';

// Spec 090: the stored invoice totals have their own tests; here only the calls are checked.
jest.mock('@finance/data/datasource/cardInvoiceTotals', () => ({
  ...jest.requireActual('@finance/data/datasource/cardInvoiceTotals'),
  invoiceTotalsKeysWhere: jest.fn().mockResolvedValue([]),
  refreshCardInvoiceTotals: jest.fn().mockResolvedValue(undefined),
}));

// region Mocks

const transactionMock: FinancialTransactionWithRelations = {
  account: { icon: 'bank', id: faker.string.uuid(), name: 'Checking' },
  account_id: faker.string.uuid(),
  amount_estimated: false,
  category: {
    exclude_from_totals: false,
    icon: 'cart',
    icon_color: '#2E7D32',
    id: faker.string.uuid(),
    name: 'Groceries',
    system_key: null,
  },
  category_id: faker.string.uuid(),
  created_at: faker.date.past(),
  credit_card: null,
  credit_card_id: null,
  currency: 'BRL' as const,
  date: new Date('2026-10-03T00:00:00.000Z'),
  description: 'Weekly groceries',
  description_inherited: false,
  early_payment: null,
  external_lock: null,
  financing_id: null,
  financing_month: null,
  fx_rate: null,
  fx_rate_source: null,
  id: faker.string.uuid(),
  installment_number: null,
  installment_plan: null,
  installment_plan_id: null,
  invoice_month: null,
  iof_amount: null,
  notes: null,
  occurrence_number: null,
  original_amount: null,
  original_currency: null,
  owner: 'USER',
  owner_id: faker.string.uuid(),
  paid: true,
  paid_from_transaction: null,
  paid_from_transaction_id: null,
  payment_method: null,
  prepayment_id: null,
  projected: false,
  recurrence: null,
  recurrence_id: null,
  refunded_plan: null,
  refunded_plan_id: null,
  refunded_transaction: null,
  refunded_transaction_id: null,
  routine_id: null,
  routine_task_id: null,
  split_id: null,
  split_position: null,
  stock_purchase_id: null,
  transfer_id: null,
  trip_booking_id: null,
  trip_id: null,
  type: 'EXPENSE',
  updated_at: faker.date.recent(),
  value: 23490,
};
const ownersMock = [{ owner: OwnerType.USER, ownerId: transactionMock.owner_id }];
const includeMock = {
  account: { select: { icon: true, id: true, name: true } },
  category: {
    select: {
      exclude_from_totals: true,
      icon: true,
      icon_color: true,
      id: true,
      name: true,
      system_key: true,
    },
  },
  credit_card: { select: { color: true, id: true, last_digits: true, title: true } },
  early_payment: { select: { credit_card_id: true, id: true, invoice_month: true } },
  installment_plan: { select: { installment_count: true } },
  paid_from_transaction: {
    select: { account: { select: { name: true } }, account_id: true },
  },
  recurrence: {
    select: {
      end_date: true,
      first_number: true,
      frequency_interval: true,
      frequency_unit: true,
      routine_managed: true,
      start_date: true,
    },
  },
  refunded_plan: { select: { description: true } },
  refunded_transaction: { select: { description: true } },
  tags: {
    orderBy: { position: 'asc' },
    select: { tag: { select: { id: true, name: true } } },
  },
};

// endregion Mocks

// region Spies

const accountUpdateSpy = jest.fn();
const paymentFindFirstSpy = jest.fn();
const countSpy = jest.fn();
const planCountSpy = jest.fn();
const createSpy = jest.fn();
const createManyAndReturnSpy = jest.fn();
const deleteManySpy = jest.fn();
const findFirstSpy = jest.fn();
const findManySpy = jest.fn();
const groupBySpy = jest.fn();
const inboxUpdateSpy = jest.fn();
const invoiceTotalsFindManySpy = jest.fn();
const findUniqueSpy = jest.fn();
const recurrenceCountSpy = jest.fn();
const queryRawSpy = jest.fn();
const transactionSpy = jest.fn();
const updateSpy = jest.fn();
const findUniqueOrThrowSpy = jest.fn();
const tagCreateSpy = jest.fn();
const tagFindManySpy = jest.fn();
const tagLinkCreateManySpy = jest.fn();
const tagLinkDeleteManySpy = jest.fn();
const tagLinkFindManySpy = jest.fn();

// endregion Spies

// The interactive $transaction hands the same client to the callback, so one object plays both roles.
const clientMock = {
  $queryRaw: queryRawSpy,
  $transaction: transactionSpy,
  financeInboxItem: { update: inboxUpdateSpy },
  financialAccount: { update: accountUpdateSpy },
  financialCardInvoiceTotal: { findMany: invoiceTotalsFindManySpy },
  financialInstallmentPlan: { count: planCountSpy },
  financialInvoicePayment: { findFirst: paymentFindFirstSpy },
  financialRecurrence: { count: recurrenceCountSpy },
  financialTag: { create: tagCreateSpy, findMany: tagFindManySpy },
  financialTransaction: {
    count: countSpy,
    create: createSpy,
    createManyAndReturn: createManyAndReturnSpy,
    deleteMany: deleteManySpy,
    findFirst: findFirstSpy,
    findMany: findManySpy,
    findUnique: findUniqueSpy,
    findUniqueOrThrow: findUniqueOrThrowSpy,
    groupBy: groupBySpy,
    update: updateSpy,
  },
  financialTransactionTag: {
    createMany: tagLinkCreateManySpy,
    deleteMany: tagLinkDeleteManySpy,
    findMany: tagLinkFindManySpy,
  },
};
const databaseMock = { client: clientMock } as unknown as Database;

let setup: FinanceTransactionDatasource;

beforeEach(async () => {
  jest.clearAllMocks();
  findManySpy.mockResolvedValue([]);
  tagFindManySpy.mockResolvedValue([]);
  transactionSpy.mockImplementation(async (callback: (tx: unknown) => Promise<unknown>) =>
    callback(clientMock),
  );

  const module = await Test.createTestingModule({
    providers: [FinanceTransactionDatasource, { provide: Database, useValue: databaseMock }],
  }).compile();

  setup = module.get<FinanceTransactionDatasource>(FinanceTransactionDatasource);
});

const mocks = { include: includeMock, owners: ownersMock, transaction: transactionMock };
const spies = {
  accountUpdate: accountUpdateSpy,
  count: countSpy,
  create: createSpy,
  createManyAndReturn: createManyAndReturnSpy,
  deleteMany: deleteManySpy,
  findFirst: findFirstSpy,
  findMany: findManySpy,
  findUnique: findUniqueSpy,
  findUniqueOrThrow: findUniqueOrThrowSpy,
  groupBy: groupBySpy,
  inboxUpdate: inboxUpdateSpy,
  invoiceTotalsFindMany: invoiceTotalsFindManySpy,
  invoiceTotalsKeysWhere: jest.mocked(invoiceTotalsKeysWhere),
  paymentFindFirst: paymentFindFirstSpy,
  planCount: planCountSpy,
  queryRaw: queryRawSpy,
  recurrenceCount: recurrenceCountSpy,
  refreshInvoiceTotals: jest.mocked(refreshCardInvoiceTotals),
  tagCreate: tagCreateSpy,
  tagFindMany: tagFindManySpy,
  tagLinkCreateMany: tagLinkCreateManySpy,
  tagLinkDeleteMany: tagLinkDeleteManySpy,
  tagLinkFindMany: tagLinkFindManySpy,
  transaction: transactionSpy,
  update: updateSpy,
};

export { mocks, setup, spies };
