import { mocks, setup } from './index.mocks';

describe('toDomain', () => {
  it('SHOULD convert cents, rate, months AND order the fees by position', () => {
    const entity = setup.toDomain(mocks.row);

    expect(entity).toMatchObject({
      installments: 119,
      principal: 17850000,
      rateValue: 10.5,
      startMonth: '2027-01',
    });
    expect(entity.fees.map((fee) => fee.name)).toEqual(['Admin', 'Insurance']);
    expect(entity.feesTotal).toBe(8730);
  });
});

describe('fixed installment (spec 171)', () => {
  it('SHOULD default a row to SAC with a null amount', () => {
    expect(setup.toDomain(mocks.row)).toMatchObject({ installmentAmount: null, termKind: 'SAC' });
  });

  it('SHOULD convert the fixed amount of a financing AND of a PAYMENT_CHANGE event', () => {
    expect(
      setup.toDomain({
        ...mocks.row,
        installment_amount: BigInt(300000),
        term_kind: 'FIXED_INSTALLMENT',
      }),
    ).toMatchObject({ installmentAmount: 300000, termKind: 'FIXED_INSTALLMENT' });
    expect(
      setup.eventToDomain({
        ...mocks.event,
        balance: null,
        installment_amount: BigInt(350000),
        kind: 'PAYMENT_CHANGE',
      }),
    ).toMatchObject({ installmentAmount: 350000, kind: 'PAYMENT_CHANGE' });
  });
});

describe('eventToDomain', () => {
  it('SHOULD convert the balance and the date', () => {
    expect(setup.eventToDomain(mocks.event)).toMatchObject({
      balance: 17851240,
      date: '2027-01-20',
      kind: 'BALANCE_ADJUSTMENT',
    });
  });
});

describe('paymentToDomain', () => {
  it('SHOULD carry the event id AND mode of an extra payment, with a null month', () => {
    expect(setup.paymentToDomain(mocks.payment)).toEqual({
      amount: 150000,
      date: '2027-01-10',
      description: 'Apartment · installment 1 of 119',
      eventId: 'event-2',
      financingId: 'financing-1',
      mode: 'REDUCE_TERM',
      month: null,
      transactionId: 'transaction-1',
    });
  });

  it('SHOULD turn the financing month of an installment row into YYYY-MM', () => {
    expect(
      setup.paymentToDomain({
        ...mocks.payment,
        financing_event: null,
        financing_month: new Date('2027-03-01T00:00:00.000Z'),
      }),
    ).toMatchObject({ eventId: null, mode: null, month: '2027-03' });
  });
});
