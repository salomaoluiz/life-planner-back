import { RecurrenceUnit, SystemCategoryKey } from '@finance/domain/enum';

import { FinanceTransactionMapper } from './index';
import { mocks } from './index.mocks';

describe('FinanceTransactionMapper.toDomain', () => {
  it('SHOULD map columns, embed the account / category summaries AND turn the date into YYYY-MM-DD', () => {
    expect(FinanceTransactionMapper.toDomain(mocks.raw)).toEqual({
      account: { icon: 'bank', id: mocks.raw.account?.id, name: 'Checking' },
      accountId: mocks.raw.account_id,
      amountEstimated: false,
      category: {
        excludeFromTotals: false,
        icon: 'cart',
        iconColor: '#2E7D32',
        id: mocks.raw.category.id,
        name: 'Groceries',
        systemKey: null,
      },
      categoryId: mocks.raw.category_id,
      createdAt: mocks.raw.created_at,
      creditCard: null,
      creditCardId: null,
      currency: 'BRL' as const,
      date: '2026-10-03',
      description: 'Weekly groceries',
      descriptionInherited: false,
      earlyPayment: null,
      externalLock: null,
      financingId: null,
      id: mocks.raw.id,
      installmentCount: null,
      installmentNumber: null,
      installmentPlanId: null,
      invoiceMonth: null,
      iofAmount: null,
      local: null,
      notes: null,
      occurrenceCount: null,
      occurrenceNumber: null,
      owner: 'FAMILY',
      ownerId: mocks.raw.owner_id,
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
      type: 'EXPENSE',
      updatedAt: mocks.raw.updated_at,
      value: 23490,
    });
  });

  it('SHOULD keep the same calendar day for a date stored at the very end of the UTC day', () => {
    const raw = { ...mocks.raw, date: new Date('2026-10-03T23:59:59.999Z') };

    expect(FinanceTransactionMapper.toDomain(raw).date).toBe('2026-10-03');
  });
});

it('SHOULD map the transfer id of a transfer row (spec 098)', () => {
  expect(FinanceTransactionMapper.toDomain(mocks.raw).transferId).toBeNull();
  expect(
    FinanceTransactionMapper.toDomain({
      ...mocks.raw,
      trip: { name: 'Lisbon' },
      trip_id: 'trip-1',
    }),
  ).toMatchObject({
    tripId: 'trip-1',
    tripName: 'Lisbon',
  });
  expect(
    FinanceTransactionMapper.toDomain({ ...mocks.raw, transfer_id: 'transfer-1' }).transferId,
  ).toBe('transfer-1');
});

it('SHOULD map the projected flag (spec 096)', () => {
  expect(FinanceTransactionMapper.toDomain({ ...mocks.raw, projected: true }).projected).toBe(true);
});

it('SHOULD map a system category: its key as the enum AND excludeFromTotals', () => {
  const result = FinanceTransactionMapper.toDomain({
    ...mocks.raw,
    category: {
      ...mocks.raw.category,
      exclude_from_totals: true,
      name: 'Balance adjustment',
      system_key: 'BALANCE_ADJUSTMENT',
    },
  });

  expect(result.category.systemKey).toBe(SystemCategoryKey.BALANCE_ADJUSTMENT);
  expect(result.category.excludeFromTotals).toBe(true);
});

describe('FinanceTransactionMapper.toDomain (card purchase)', () => {
  it('SHOULD map a card purchase with a null account', () => {
    const result = FinanceTransactionMapper.toDomain({
      ...mocks.raw,
      account: null,
      account_id: null,
      credit_card: { color: '#2B3A8C', id: 'card-1', last_digits: '1234', title: 'Main card' },
      credit_card_id: 'card-1',
      invoice_month: '2026-10',
    });

    expect(result.account).toBeNull();
    expect(result.accountId).toBeNull();
    expect(result.creditCard).toEqual({
      color: '#2B3A8C',
      id: 'card-1',
      lastDigits: '1234',
      title: 'Main card',
    });
    expect(result.invoiceMonth).toBe('2026-10');
  });
});

it('SHOULD map the installment columns AND the plan count', () => {
  const result = FinanceTransactionMapper.toDomain({
    ...mocks.raw,
    installment_number: 3,
    installment_plan: { installment_count: 10 },
    installment_plan_id: 'plan-1',
  });

  expect(result.installmentCount).toBe(10);
  expect(result.installmentNumber).toBe(3);
  expect(result.installmentPlanId).toBe('plan-1');
});

it('SHOULD map the credit columns: refunded name, payment method and the debit account', () => {
  const result = FinanceTransactionMapper.toDomain({
    ...mocks.raw,
    paid_from_transaction: { account: { name: 'Checking' }, account_id: 'account-1' },
    paid_from_transaction_id: 'debit-1',
    payment_method: 'ACCOUNT',
    prepayment_id: 'prepayment-1',
    refunded_plan: { description: 'Notebook' },
    refunded_plan_id: 'plan-1',
  });

  expect(result).toMatchObject({
    paidFromAccountId: 'account-1',
    paidFromAccountName: 'Checking',
    paidFromTransactionId: 'debit-1',
    paymentMethod: 'ACCOUNT',
    prepaymentId: 'prepayment-1',
    refundedName: 'Notebook',
    refundedPlanId: 'plan-1',
  });
});

it('SHOULD map the early payment an account debit row belongs to', () => {
  const result = FinanceTransactionMapper.toDomain({
    ...mocks.raw,
    early_payment: { credit_card_id: 'card-1', id: 'early-1', invoice_month: '2026-10' },
  });

  expect(result.earlyPayment).toEqual({
    creditCardId: 'card-1',
    id: 'early-1',
    invoiceMonth: '2026-10',
  });
});

describe('FinanceTransactionMapper paid', () => {
  it('SHOULD map a NULL paid (card row) to false', () => {
    expect(FinanceTransactionMapper.toDomain({ ...mocks.raw, paid: null }).paid).toBe(false);
  });
});

describe('FinanceTransactionMapper.toDomain recurrence', () => {
  it('SHOULD expose the series position, frequency AND the total when the series has an end date', () => {
    const recurrenceId = 'recurrence-id';
    const raw = {
      ...mocks.raw,
      occurrence_number: 3,
      recurrence: {
        end_date: new Date('2027-09-05T00:00:00.000Z'),
        first_number: 1,
        frequency_interval: 1,
        frequency_unit: 'MONTH' as const,
        start_date: new Date('2026-10-05T00:00:00.000Z'),
      },
      recurrence_id: recurrenceId,
    };

    expect(FinanceTransactionMapper.toDomain(raw)).toMatchObject({
      occurrenceCount: 12,
      occurrenceNumber: 3,
      recurrenceFrequency: { interval: 1, unit: RecurrenceUnit.MONTH },
      recurrenceId,
    });
  });

  it('SHOULD leave the total null when the series has no end date', () => {
    const raw = {
      ...mocks.raw,
      occurrence_number: 1,
      recurrence: {
        end_date: null,
        first_number: 1,
        frequency_interval: 1,
        frequency_unit: 'WEEK' as const,
        start_date: new Date('2026-10-05T00:00:00.000Z'),
      },
      recurrence_id: 'recurrence-id',
    };

    expect(FinanceTransactionMapper.toDomain(raw).occurrenceCount).toBeNull();
  });
});

describe('FinanceTransactionMapper.toDomain notes', () => {
  it('SHOULD map the notes text with its line breaks', () => {
    const raw = { ...mocks.raw, notes: 'Casa\nAeroporto' };

    expect(FinanceTransactionMapper.toDomain(raw).notes).toBe('Casa\nAeroporto');
  });
});

it('SHOULD map the split of a part and the inherited description (spec 119)', () => {
  const part = FinanceTransactionMapper.toDomain({
    ...mocks.raw,
    description_inherited: true,
    split_id: 'split-1',
  });

  expect(part.splitId).toBe('split-1');
  expect(part.descriptionInherited).toBe(true);
});

it('SHOULD map the routine and its task, and default both to null (spec 187)', () => {
  const linked = FinanceTransactionMapper.toDomain({
    ...mocks.raw,
    routine_id: 'routine-1',
    routine_task_id: 'task-1',
  });

  expect(linked).toMatchObject({ routineId: 'routine-1', routineTaskId: 'task-1' });
  expect(FinanceTransactionMapper.toDomain(mocks.raw)).toMatchObject({
    routineId: null,
    routineTaskId: null,
  });
});
