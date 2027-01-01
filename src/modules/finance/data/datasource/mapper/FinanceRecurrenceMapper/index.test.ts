import { RecurrenceUnit } from '@finance/domain/enum';

import { FinanceRecurrenceMapper } from './index';
import { mocks } from './index.mocks';

describe('FinanceRecurrenceMapper.toDomain', () => {
  it('SHOULD map columns, summaries, calendar dates AND the total of the series', () => {
    expect(FinanceRecurrenceMapper.toDomain(mocks.raw)).toEqual({
      account: { icon: 'bank', id: mocks.raw.account?.id, name: 'Checking' },
      accountId: mocks.raw.account_id,
      amountIn: null,
      category: {
        excludeFromTotals: false,
        icon: 'home',
        iconColor: '#2E7D32',
        id: mocks.raw.category.id,
        name: 'Rent',
        systemKey: null,
      },
      categoryId: mocks.raw.category_id,
      createdAt: mocks.raw.created_at,
      creditCard: null,
      creditCardId: null,
      currency: 'BRL' as const,
      description: 'Rent',
      endDate: '2027-09-05',
      firstNumber: 1,
      frequency: { interval: 1, unit: RecurrenceUnit.MONTH },
      id: mocks.raw.id,
      lastGeneratedNumber: 1,
      nextOccurrenceDate: '2026-11-05',
      notes: null,
      occurrenceCount: 12,
      owner: 'USER',
      ownerId: mocks.raw.owner_id,
      projected: false,
      routineEndedReason: null,
      routineId: null,
      routineManaged: false,
      routineTaskId: null,
      skippedNumbers: [3],
      startDate: '2026-10-05',
      status: 'ACTIVE',
      tags: [],
      toAccount: null,
      toAccountId: null,
      toCurrency: null,
      tripId: null,
      type: 'EXPENSE',
      updatedAt: mocks.raw.updated_at,
      value: 200000,
    });
  });

  it('SHOULD map a card series without end date AND without next occurrence', () => {
    const raw = {
      ...mocks.raw,
      account: null,
      account_id: null,
      credit_card: { color: '#112233', id: 'card-1', last_digits: null, title: 'Card' },
      credit_card_id: 'card-1',
      end_date: null,
      next_occurrence_date: null,
      status: 'ENDED' as const,
    };

    expect(FinanceRecurrenceMapper.toDomain(raw)).toMatchObject({
      account: null,
      creditCard: { color: '#112233', id: 'card-1', lastDigits: undefined, title: 'Card' },
      endDate: null,
      nextOccurrenceDate: null,
      occurrenceCount: null,
      status: 'ENDED',
    });
  });

  it('SHOULD keep the system key of a system category', () => {
    const raw = {
      ...mocks.raw,
      category: { ...mocks.raw.category, system_key: 'CARD_REFUND' as const },
    };

    expect(FinanceRecurrenceMapper.toDomain(raw).category.systemKey).toBe('CARD_REFUND');
  });
});

describe('FinanceRecurrenceMapper.toDomain notes', () => {
  it('SHOULD map the notes text with its line breaks', () => {
    const raw = { ...mocks.raw, notes: 'Casa\nAeroporto' };

    expect(FinanceRecurrenceMapper.toDomain(raw).notes).toBe('Casa\nAeroporto');
  });
});

it('SHOULD map the destination of a transfer series (spec 098)', () => {
  const entity = FinanceRecurrenceMapper.toDomain({
    ...mocks.raw,
    amount_in: 20000,
    to_account: { currency: 'USD', icon: 'bank', id: 'acc-to', name: 'Savings' },
    to_account_id: 'acc-to',
  });

  expect(entity).toMatchObject({
    amountIn: 20000,
    toAccount: { icon: 'bank', id: 'acc-to', name: 'Savings' },
    toAccountId: 'acc-to',
    toCurrency: 'USD',
  });
});

it('SHOULD map the routine and its task of the series (spec 187)', () => {
  expect(
    FinanceRecurrenceMapper.toDomain({
      ...mocks.raw,
      routine_id: 'routine-1',
      routine_task_id: 'task-1',
    }),
  ).toMatchObject({ routineId: 'routine-1', routineTaskId: 'task-1' });
  expect(FinanceRecurrenceMapper.toDomain(mocks.raw)).toMatchObject({
    routineId: null,
    routineTaskId: null,
  });
});

it('SHOULD map routineManaged (default false) and the ended reason of the series (spec 188)', () => {
  expect(
    FinanceRecurrenceMapper.toDomain({
      ...mocks.raw,
      routine_ended_reason: 'PLAN_REMOVED',
      routine_id: 'routine-1',
      routine_managed: true,
      routine_task_id: 'task-1',
    }),
  ).toMatchObject({ routineEndedReason: 'PLAN_REMOVED', routineManaged: true });
  expect(FinanceRecurrenceMapper.toDomain(mocks.raw)).toMatchObject({
    routineEndedReason: null,
    routineManaged: false,
  });
});
