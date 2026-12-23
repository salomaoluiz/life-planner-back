import {
  FinancingEventRow,
  FinancingPaymentDatasourceRow,
  FinancingRow,
} from '@finance/data/repository/datasource/IFinanceFinancingDatasource';

import { FinancingMapper } from './index';

// region Mocks

const rowMock = {
  account_id: 'account-1',
  amortization_mode: 'REDUCE_TERM',
  archived_at: null,
  category_id: 'category-1',
  color: '#336699',
  created_at: new Date('2026-12-01T10:00:00.000Z'),
  created_by: 'user-1',
  currency: 'BRL',
  fees: [
    { amount: 2500, financing_id: 'financing-1', id: 'fee-2', name: 'Insurance', position: 1 },
    { amount: 6230, financing_id: 'financing-1', id: 'fee-1', name: 'Admin', position: 0 },
  ],
  icon: 'home',
  id: 'financing-1',
  installment_amount: null,
  installments: 119,
  name: 'Apartment',
  notes: null,
  owner: 'USER',
  owner_id: 'user-1',
  payment_day: 10,
  principal: BigInt(17850000),
  rate_unit: 'YEAR',
  rate_value: '10.5000',
  start_month: new Date('2027-01-01T00:00:00.000Z'),
  term_kind: 'SAC',
  updated_at: new Date('2026-12-02T10:00:00.000Z'),
} as unknown as FinancingRow;
const eventRowMock = {
  balance: BigInt(17851240),
  created_at: new Date('2026-12-05T10:00:00.000Z'),
  created_by: 'user-1',
  date: new Date('2027-01-20T00:00:00.000Z'),
  financing_id: 'financing-1',
  id: 'event-1',
  installment_amount: null,
  installments: null,
  kind: 'BALANCE_ADJUSTMENT',
  mode: null,
  transaction_id: null,
} as unknown as FinancingEventRow;
const paymentRowMock: FinancingPaymentDatasourceRow = {
  date: new Date('2027-01-10T00:00:00.000Z'),
  description: 'Apartment · installment 1 of 119',
  financing_event: { id: 'event-2', mode: 'REDUCE_TERM' },
  financing_id: 'financing-1',
  financing_month: null,
  id: 'transaction-1',
  value: 150000,
};

// endregion Mocks

const mocks = { event: eventRowMock, payment: paymentRowMock, row: rowMock };
const spies = {};
const setup = FinancingMapper;

export { mocks, setup, spies };
