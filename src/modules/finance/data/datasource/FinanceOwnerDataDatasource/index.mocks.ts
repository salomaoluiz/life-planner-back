import { Test } from '@nestjs/testing';

import {
  invoiceTotalsKeysWhere,
  refreshCardInvoiceTotals,
} from '@finance/data/datasource/cardInvoiceTotals';
import { Database } from '@shared/infra/db/Database';

import { FinanceOwnerDataDatasource } from './index';

// Spec 090: the stored invoice totals have their own tests; here only the calls are checked.
jest.mock('@finance/data/datasource/cardInvoiceTotals', () => ({
  ...jest.requireActual('@finance/data/datasource/cardInvoiceTotals'),
  invoiceTotalsKeysWhere: jest.fn().mockResolvedValue([]),
  refreshCardInvoiceTotals: jest.fn().mockResolvedValue(undefined),
}));

// region Spies

const accountDeleteManySpy = jest.fn();
const categoryDeleteManySpy = jest.fn();
const creditCardDeleteManySpy = jest.fn();
const financingDeleteManySpy = jest.fn();
const goalDeleteManySpy = jest.fn();
const inboxDeleteManySpy = jest.fn();
const inboxVersionDeleteManySpy = jest.fn();
const reinvestmentSettingsDeleteManySpy = jest.fn();
const paymentDeleteManySpy = jest.fn();
const planDeleteManySpy = jest.fn();
const recurrenceDeleteManySpy = jest.fn();
const prepaymentDeleteManySpy = jest.fn();
const prepaymentUpdateManySpy = jest.fn();
const splitDeleteManySpy = jest.fn();
const tagDeleteManySpy = jest.fn();
const transactionDeleteManySpy = jest.fn();
const transferDeleteManySpy = jest.fn();
const transactionSpy = jest.fn();

// endregion Spies

const clientMock = {
  $transaction: transactionSpy,
  financeGoal: { deleteMany: goalDeleteManySpy },
  financeInboxItem: { deleteMany: inboxDeleteManySpy },
  financeInboxVersion: { deleteMany: inboxVersionDeleteManySpy },
  financialAccount: { deleteMany: accountDeleteManySpy },
  financialCategory: { deleteMany: categoryDeleteManySpy },
  financialCreditCard: { deleteMany: creditCardDeleteManySpy },
  financialFinancing: { deleteMany: financingDeleteManySpy },
  financialInstallmentPlan: { deleteMany: planDeleteManySpy },
  financialInstallmentPrepayment: {
    deleteMany: prepaymentDeleteManySpy,
    updateMany: prepaymentUpdateManySpy,
  },
  financialInvoicePayment: { deleteMany: paymentDeleteManySpy },
  financialRecurrence: { deleteMany: recurrenceDeleteManySpy },
  financialSplit: { deleteMany: splitDeleteManySpy },
  financialTag: { deleteMany: tagDeleteManySpy },
  financialTransaction: { deleteMany: transactionDeleteManySpy },
  financialTransfer: { deleteMany: transferDeleteManySpy },
  investmentReinvestmentSettings: { deleteMany: reinvestmentSettingsDeleteManySpy },
};
const databaseMock = { client: clientMock } as unknown as Database;

let setup: FinanceOwnerDataDatasource;

beforeEach(async () => {
  jest.clearAllMocks();
  transactionSpy.mockImplementation(async (callback: (tx: unknown) => Promise<unknown>) =>
    callback(clientMock),
  );
  [
    accountDeleteManySpy,
    categoryDeleteManySpy,
    creditCardDeleteManySpy,
    inboxDeleteManySpy,
    inboxVersionDeleteManySpy,
    paymentDeleteManySpy,
    planDeleteManySpy,
    prepaymentDeleteManySpy,
    prepaymentUpdateManySpy,
    recurrenceDeleteManySpy,
    reinvestmentSettingsDeleteManySpy,
    splitDeleteManySpy,
    tagDeleteManySpy,
    transactionDeleteManySpy,
    transferDeleteManySpy,
  ].forEach((spy) => {
    spy.mockReset();
    spy.mockResolvedValue({ count: 0 });
  });

  const module = await Test.createTestingModule({
    providers: [FinanceOwnerDataDatasource, { provide: Database, useValue: databaseMock }],
  }).compile();

  setup = module.get(FinanceOwnerDataDatasource);
});

const mocks = {};
const spies = {
  accountDeleteMany: accountDeleteManySpy,
  categoryDeleteMany: categoryDeleteManySpy,
  creditCardDeleteMany: creditCardDeleteManySpy,
  financingDeleteMany: financingDeleteManySpy,
  goalDeleteMany: goalDeleteManySpy,
  inboxDeleteMany: inboxDeleteManySpy,
  inboxVersionDeleteMany: inboxVersionDeleteManySpy,
  invoiceTotalsKeysWhere: jest.mocked(invoiceTotalsKeysWhere),
  paymentDeleteMany: paymentDeleteManySpy,
  planDeleteMany: planDeleteManySpy,
  prepaymentDeleteMany: prepaymentDeleteManySpy,
  prepaymentUpdateMany: prepaymentUpdateManySpy,
  recurrenceDeleteMany: recurrenceDeleteManySpy,
  refreshInvoiceTotals: jest.mocked(refreshCardInvoiceTotals),
  reinvestmentSettingsDeleteMany: reinvestmentSettingsDeleteManySpy,
  splitDeleteMany: splitDeleteManySpy,
  tagDeleteMany: tagDeleteManySpy,
  transaction: transactionSpy,
  transactionDeleteMany: transactionDeleteManySpy,
  transferDeleteMany: transferDeleteManySpy,
};

export { mocks, setup, spies };
