import { FinanceInstallmentPlanMapper } from './index';

describe('FinanceInstallmentPlanMapper.toDomain', () => {
  it('SHOULD map the columns, the calendar date AND the rows', () => {
    const result = FinanceInstallmentPlanMapper.toDomain({
      category_id: 'cat-1',
      created_at: new Date('2026-10-01T00:00:00.000Z'),
      credit_card_id: 'card-1',
      currency: 'BRL' as const,
      date: new Date('2026-10-20T00:00:00.000Z'),
      description: 'Notebook',
      id: 'plan-1',
      installment_count: 10,
      notes: null,
      owner: 'USER',
      owner_id: 'owner-1',
      prepayment: null,
      routine_id: null,
      routine_task_id: null,
      total_value: 512000,
      transactions: [],
      trip_booking_id: null,
      trip_id: null,
      updated_at: new Date('2026-10-02T00:00:00.000Z'),
    });

    expect(result).toEqual(
      expect.objectContaining({
        categoryId: 'cat-1',
        creditCardId: 'card-1',
        date: '2026-10-20',
        installmentCount: 10,
        installments: [],
        owner: 'USER',
        totalValue: 512000,
      }),
    );
  });

  it('SHOULD map the prepayment summary with its discount', () => {
    const result = FinanceInstallmentPlanMapper.toDomain({
      category_id: 'cat-1',
      created_at: new Date('2026-10-01T00:00:00.000Z'),
      credit_card_id: 'card-1',
      currency: 'BRL' as const,
      date: new Date('2026-10-20T00:00:00.000Z'),
      description: 'Notebook',
      id: 'plan-1',
      installment_count: 10,
      notes: null,
      owner: 'USER',
      owner_id: 'owner-1',
      prepayment: {
        created_at: new Date('2026-10-16T00:00:00.000Z'),
        date: new Date('2026-10-16T00:00:00.000Z'),
        discount_transaction: { value: 12000 },
        discount_transaction_id: 'discount-1',
        id: 'prepayment-1',
        installment_plan_id: 'plan-1',
        original_months: {},
        owner: 'USER',
        owner_id: 'owner-1',
        target_invoice_month: '2026-10',
        updated_at: new Date('2026-10-16T00:00:00.000Z'),
      },
      routine_id: null,
      routine_task_id: null,
      total_value: 512000,
      transactions: [],
      trip_booking_id: null,
      trip_id: null,
      updated_at: new Date('2026-10-02T00:00:00.000Z'),
    });

    expect(result.prepayment).toEqual({
      date: '2026-10-16',
      discount: 12000,
      id: 'prepayment-1',
      targetInvoiceMonth: '2026-10',
    });
  });

  it('SHOULD map the notes of the plan', () => {
    const result = FinanceInstallmentPlanMapper.toDomain({
      category_id: 'cat-1',
      created_at: new Date('2026-10-01T00:00:00.000Z'),
      credit_card_id: 'card-1',
      currency: 'BRL' as const,
      date: new Date('2026-10-20T00:00:00.000Z'),
      description: 'Notebook',
      id: 'plan-1',
      installment_count: 10,
      notes: 'Black Friday',
      owner: 'USER',
      owner_id: 'owner-1',
      prepayment: null,
      routine_id: null,
      routine_task_id: null,
      total_value: 512000,
      transactions: [],
      trip_booking_id: null,
      trip_id: null,
      updated_at: new Date('2026-10-02T00:00:00.000Z'),
    });

    expect(result.notes).toBe('Black Friday');
  });
});

describe('FinanceInstallmentPlanMapper routine link (spec 187)', () => {
  const raw = {
    category_id: 'category-1',
    created_at: new Date('2026-10-01T00:00:00.000Z'),
    credit_card_id: 'card-1',
    currency: 'BRL',
    date: new Date('2026-10-02T00:00:00.000Z'),
    description: 'Fridge',
    id: 'plan-1',
    installment_count: 2,
    notes: null,
    owner: 'USER',
    owner_id: 'user-1',
    prepayment: null,
    routine_id: null,
    routine_task_id: null,
    total_value: 1000,
    transactions: [],
    trip_booking_id: null,
    trip_id: null,
    updated_at: new Date('2026-10-02T00:00:00.000Z'),
  };

  it('SHOULD map the pair and default both to null', () => {
    expect(
      FinanceInstallmentPlanMapper.toDomain({
        ...raw,
        routine_id: 'routine-1',
        routine_task_id: 'task-1',
      } as never),
    ).toMatchObject({ routineId: 'routine-1', routineTaskId: 'task-1' });
    expect(FinanceInstallmentPlanMapper.toDomain(raw as never)).toMatchObject({
      routineId: null,
      routineTaskId: null,
    });
  });
});
