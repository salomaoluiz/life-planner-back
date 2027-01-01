import { TransactionType } from '@finance/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import TransactionEntity from './index';

// region Mocks

const paramsMock: TransactionEntity = {
  account: { icon: 'bank', id: 'account-uuid-1', name: 'Checking' },
  accountId: 'account-uuid-1',
  amountEstimated: false,
  category: {
    excludeFromTotals: false,
    icon: 'cart',
    iconColor: '#2E7D32',
    id: 'category-uuid-1',
    name: 'Groceries',
    systemKey: null,
  },
  categoryId: 'category-uuid-1',
  createdAt: new Date('2026-10-04T12:00:00.000Z'),
  creditCard: null,
  creditCardId: null,
  currency: 'BRL' as const,
  date: '2026-10-03',
  description: 'Weekly groceries',
  descriptionInherited: false,
  earlyPayment: null,
  externalLock: null,
  financingId: null,
  id: 'transaction-uuid-1',
  installmentCount: null,
  installmentNumber: null,
  installmentPlanId: null,
  invoiceMonth: null,
  iofAmount: null,
  local: null,
  notes: null,
  occurrenceCount: null,
  occurrenceNumber: null,
  owner: OwnerType.USER,
  ownerId: 'owner-uuid-1',
  paid: true,
  paidFromAccountId: null,
  paidFromAccountName: null,
  paidFromTransactionId: null,
  paymentMethod: null,
  prepaymentId: null,
  projected: false,
  recurrenceFrequency: null,
  recurrenceId: null,
  refundedName: null,
  refundedPlanId: null,
  refundedTransactionId: null,
  routineId: null,
  routineManaged: false,
  routineTaskId: null,
  splitId: null,
  splitPosition: null,
  stockPurchaseId: null,
  tags: [],
  transferId: null,
  tripId: null,
  tripName: null,
  type: TransactionType.EXPENSE,
  updatedAt: new Date('2026-10-04T13:00:00.000Z'),
  value: 23490,
};

// endregion Mocks

function setup(params = paramsMock) {
  return new TransactionEntity(params);
}

const mocks = { params: paramsMock };
const spies = {};

export { mocks, setup, spies };
