import { faker } from '@faker-js/faker';

import { FinancialTransactionWithRelations } from '@finance/data/repository/datasource/IFinanceTransactionDatasource';

// region Mocks

const rawTransactionMock: FinancialTransactionWithRelations = {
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
  owner: 'FAMILY',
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

// endregion Mocks

export const mocks = { raw: rawTransactionMock };
