import { UnprocessableEntityException } from '@nestjs/common';

import { FinanceTripClosingRepository } from './index';

const tx = {
  $executeRaw: jest.fn(),
  $queryRaw: jest.fn(),
  financialAccount: { update: jest.fn() },
  financialInvoicePayment: { findMany: jest.fn() },
  financialTransaction: { findMany: jest.fn() },
};
const client = {
  $transaction: jest.fn(async (run: (value: typeof tx) => unknown) => run(tx)),
  financialCreditCard: { findMany: jest.fn() },
  financialInvoicePayment: { findMany: jest.fn() },
  financialTransaction: {
    aggregate: jest.fn(),
    count: jest.fn(),
    findMany: jest.fn(),
    groupBy: jest.fn(),
  },
  trip: { findMany: jest.fn() },
  tripTraveler: { findMany: jest.fn() },
};
const setup = new FinanceTripClosingRepository({ client } as never);

function locked(overrides: Record<string, unknown> = {}) {
  return {
    account_id: null,
    amount_estimated: true,
    credit_card_id: 'card-1',
    id: 'r1',
    invoice_month: '2027-03',
    paid: null,
    type: 'EXPENSE',
    value: 5000,
    ...overrides,
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  client.$transaction.mockImplementation(async (run: (value: typeof tx) => unknown) => run(tx));
});

describe('confirmAmounts', () => {
  it('SHOULD lock, update once, move the ledger AND refresh the totals', async () => {
    tx.financialTransaction.findMany.mockResolvedValue([{ credit_card_id: 'card-1' }]);
    tx.$queryRaw.mockResolvedValueOnce(undefined).mockResolvedValueOnce([
      locked(),
      locked({
        account_id: 'acc-1',
        credit_card_id: null,
        id: 'r2',
        invoice_month: null,
        paid: true,
      }),
    ]);
    tx.financialInvoicePayment.findMany.mockResolvedValue([]);

    const result = await setup.confirmAmounts([
      { accept: false, id: 'r1', iofAmount: 175, value: 5175 },
      { accept: true, id: 'r2', iofAmount: null, value: 0 },
    ]);

    expect(result).toEqual([
      { id: 'r1', iofAmount: 175, value: 5175 },
      { id: 'r2', iofAmount: null, value: 5000 },
    ]);
    expect(tx.$executeRaw).toHaveBeenCalledTimes(2);
  });

  it('SHOULD answer every row that is not found, not estimated or on a paid invoice', async () => {
    tx.financialTransaction.findMany.mockResolvedValue([]);
    tx.$queryRaw.mockResolvedValueOnce([locked(), locked({ amount_estimated: false, id: 'r2' })]);
    tx.financialInvoicePayment.findMany.mockResolvedValue([
      { credit_card_id: 'card-1', invoice_month: '2027-03' },
    ]);

    try {
      await setup.confirmAmounts([
        { accept: false, id: 'r1', iofAmount: 0, value: 10 },
        { accept: false, id: 'r2', iofAmount: 0, value: 10 },
        { accept: false, id: 'r3', iofAmount: 0, value: 10 },
      ]);
      throw new Error('should refuse');
    } catch (error) {
      expect(error).toBeInstanceOf(UnprocessableEntityException);
      expect((error as UnprocessableEntityException).getResponse()).toMatchObject({
        errors: [
          { code: 'INVOICE_PAID', id: 'r1' },
          { code: 'NOT_ESTIMATED', id: 'r2' },
          { code: 'NOT_FOUND', id: 'r3' },
        ],
      });
    }

    expect(tx.$executeRaw).not.toHaveBeenCalled();
  });
});

describe('reads', () => {
  it('SHOULD count and map the rows to confirm', async () => {
    client.financialTransaction.count.mockResolvedValue(3);
    client.financialTransaction.findMany.mockResolvedValue([
      {
        amount_estimated: true,
        id: 'r1',
        invoice_month: '2027-03',
        original_amount: 100,
        original_currency: 'EUR',
        owner: 'USER',
        owner_id: 'u1',
      },
    ]);

    expect(await setup.countEstimatedRows('t1')).toBe(3);
    expect(await setup.findConfirmRows(['r1'])).toEqual([
      {
        amountEstimated: true,
        id: 'r1',
        invoiceMonth: '2027-03',
        originalAmount: 100,
        originalCurrency: 'EUR',
        owner: 'USER',
        ownerId: 'u1',
      },
    ]);
  });

  it('SHOULD flag the rows of a paid invoice AND map the card', async () => {
    client.financialTransaction.findMany.mockResolvedValue([
      {
        account: null,
        account_id: null,
        credit_card: {
          closing_day: 5,
          created_at: new Date('2026-01-01'),
          currency: 'BRL',
          due_day: 12,
          id: 'card-1',
          limit: 1000,
          payment_day: null,
          title: 'Visa',
        },
        credit_card_id: 'card-1',
        date: new Date('2027-03-01T00:00:00Z'),
        description: 'Dinner',
        fx_rate: { toFixed: () => '6.200000' },
        id: 'r1',
        invoice_month: '2027-03',
        original_amount: 1000,
        original_currency: 'EUR',
        owner: 'USER',
        owner_id: 'u1',
        value: 6200,
      },
      {
        account: { name: 'Checking' },
        account_id: 'acc-1',
        credit_card: null,
        credit_card_id: null,
        date: new Date('2027-03-02T00:00:00Z'),
        description: 'Taxi',
        fx_rate: null,
        id: 'r2',
        invoice_month: null,
        original_amount: null,
        original_currency: null,
        owner: 'FAMILY',
        owner_id: 'f1',
        value: 900,
      },
    ]);
    client.financialInvoicePayment.findMany.mockResolvedValue([
      { credit_card_id: 'card-1', invoice_month: '2027-03' },
    ]);

    const rows = await setup.findEstimatedRows('t1');

    expect(rows[0]).toMatchObject({ fxRate: '6.200000', invoicePaid: true, userId: 'u1' });
    expect(rows[1]).toMatchObject({ accountName: 'Checking', invoicePaid: false, userId: null });
  });

  it('SHOULD list the unpaid rows AND sum the IOF only for readable owners', async () => {
    client.financialTransaction.findMany.mockResolvedValue([
      {
        date: new Date('2027-03-01T00:00:00Z'),
        description: 'Tax',
        id: 'a',
        owner: 'USER',
        owner_id: 'u1',
        value: 900,
      },
    ]);
    client.financialTransaction.aggregate.mockResolvedValue({ _sum: { iof_amount: 120 } });

    expect(await setup.findUnpaidRows('t1', '2027-03-10')).toEqual([
      { date: '2027-03-01', description: 'Tax', id: 'a', owner: 'USER', ownerId: 'u1', value: 900 },
    ]);
    expect(await setup.sumIof('t1', [])).toBe(0);
    expect(await setup.sumIof('t1', [{ owner: 'USER', ownerId: 'u1' }])).toBe(120);
  });
});

describe('findEstimatedInvoiceNotices', () => {
  it('SHOULD merge the groups, skip paid invoices and unlisted users', async () => {
    client.financialTransaction.groupBy.mockResolvedValue([
      {
        _count: { _all: 2 },
        credit_card_id: 'card-1',
        invoice_month: '2027-03',
        owner: 'USER',
        owner_id: 'u1',
        trip_id: 't1',
      },
      {
        _count: { _all: 1 },
        credit_card_id: 'card-1',
        invoice_month: '2027-03',
        owner: 'FAMILY',
        owner_id: 'f1',
        trip_id: 't1',
      },
      {
        _count: { _all: 1 },
        credit_card_id: 'card-1',
        invoice_month: '2027-02',
        owner: 'USER',
        owner_id: 'u1',
        trip_id: 't1',
      },
      {
        _count: { _all: 1 },
        credit_card_id: 'card-1',
        invoice_month: '2027-04',
        owner: 'USER',
        owner_id: 'u9',
        trip_id: 't1',
      },
    ]);
    client.trip.findMany.mockResolvedValue([{ id: 't1', name: 'Lisbon', status: 'DONE' }]);
    client.financialCreditCard.findMany.mockResolvedValue([
      { closing_day: 5, due_day: 12, id: 'card-1', title: 'Visa' },
    ]);
    client.tripTraveler.findMany.mockResolvedValue([{ trip_id: 't1', user_id: 'u1' }]);
    client.financialInvoicePayment.findMany.mockResolvedValue([
      { credit_card_id: 'card-1', invoice_month: '2027-02' },
    ]);

    expect(await setup.findEstimatedInvoiceNotices(['u1'])).toEqual([
      {
        cardTitle: 'Visa',
        closingDay: 5,
        count: 3,
        creditCardId: 'card-1',
        dueDay: 12,
        invoiceMonth: '2027-03',
        recipientIds: ['u1'],
        tripId: 't1',
        tripName: 'Lisbon',
      },
    ]);
  });

  it('SHOULD answer nothing without estimated rows', async () => {
    client.financialTransaction.groupBy.mockResolvedValue([]);

    expect(await setup.findEstimatedInvoiceNotices(['u1'])).toEqual([]);
  });
});

describe('sparse reads', () => {
  it('SHOULD list no payments WHEN no estimated row sits on a card AND skip groups of a cancelled trip or unknown card', async () => {
    client.financialTransaction.findMany.mockResolvedValue([
      {
        account: null,
        account_id: null,
        credit_card: null,
        credit_card_id: null,
        date: new Date('2027-03-01T00:00:00Z'),
        description: 'Cash',
        fx_rate: null,
        id: 'r1',
        invoice_month: null,
        original_amount: null,
        original_currency: null,
        owner: 'USER',
        owner_id: 'u1',
        value: 100,
      },
    ]);

    expect((await setup.findEstimatedRows('t1'))[0]).toMatchObject({
      card: null,
      invoicePaid: false,
    });
    expect(client.financialInvoicePayment.findMany).not.toHaveBeenCalled();

    client.financialTransaction.groupBy.mockResolvedValue([
      {
        _count: { _all: 1 },
        credit_card_id: 'card-1',
        invoice_month: '2027-03',
        owner: 'USER',
        owner_id: 'u1',
        trip_id: 't1',
      },
      {
        _count: { _all: 1 },
        credit_card_id: 'ghost',
        invoice_month: '2027-03',
        owner: 'USER',
        owner_id: 'u1',
        trip_id: 't2',
      },
    ]);
    client.trip.findMany.mockResolvedValue([
      { id: 't1', name: 'Gone', status: 'CANCELLED' },
      { id: 't2', name: 'Lisbon', status: 'DONE' },
    ]);
    client.financialCreditCard.findMany.mockResolvedValue([
      { closing_day: 5, due_day: 12, id: 'card-1', title: 'Visa' },
    ]);
    client.tripTraveler.findMany.mockResolvedValue([]);
    client.financialInvoicePayment.findMany.mockResolvedValue([]);

    expect(await setup.findEstimatedInvoiceNotices(['u1'])).toEqual([]);
  });

  it('SHOULD answer a zero sum WHEN the aggregate has no IOF', async () => {
    client.financialTransaction.aggregate.mockResolvedValue({ _sum: { iof_amount: null } });

    expect(await setup.sumIof('t1', [{ owner: 'USER', ownerId: 'u1' }])).toBe(0);
  });
});

describe('defensive branches', () => {
  it('SHOULD ignore groups without trip or card AND notify nobody for a family trip without unmuted members', async () => {
    client.financialTransaction.groupBy.mockResolvedValue([
      {
        _count: { _all: 1 },
        credit_card_id: null,
        invoice_month: '2027-03',
        owner: 'USER',
        owner_id: 'u1',
        trip_id: null,
      },
      {
        _count: { _all: 1 },
        credit_card_id: 'card-1',
        invoice_month: '2027-03',
        owner: 'FAMILY',
        owner_id: 'f1',
        trip_id: 't1',
      },
    ]);
    client.trip.findMany.mockResolvedValue([{ id: 't1', name: 'Lisbon', status: 'DONE' }]);
    client.financialCreditCard.findMany.mockResolvedValue([
      { closing_day: 5, due_day: 12, id: 'card-1', title: 'Visa' },
    ]);
    client.tripTraveler.findMany.mockResolvedValue([]);
    client.financialInvoicePayment.findMany.mockResolvedValue([]);

    expect(await setup.findEstimatedInvoiceNotices(['u1'])).toEqual([]);
  });

  it('SHOULD skip the payment read WHEN every item is only accepted', async () => {
    tx.financialTransaction.findMany.mockResolvedValue([]);
    tx.$queryRaw.mockResolvedValueOnce([
      locked({ account_id: 'acc-1', credit_card_id: null, invoice_month: null, paid: true }),
    ]);

    const result = await setup.confirmAmounts([
      { accept: true, id: 'r1', iofAmount: null, value: 0 },
    ]);

    expect(result).toEqual([{ id: 'r1', iofAmount: null, value: 5000 }]);
    expect(tx.financialInvoicePayment.findMany).not.toHaveBeenCalled();
  });
});
