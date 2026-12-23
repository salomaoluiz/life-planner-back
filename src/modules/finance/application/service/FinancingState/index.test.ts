import {
  buildEvent,
  buildFixedFinancing,
  buildPayment,
} from '@finance/domain/entity/mocks/FinancingEntity.fixture';
import { FinanceInboxStatus } from '@finance/domain/enum';

import { scheduleOf } from './index';
import { buildFinancing, buildItem, setup, spies } from './index.mocks';

describe('load', () => {
  it('SHOULD read payments, events and month items once for every financing', async () => {
    const other = buildFinancing({ id: 'financing-2' });
    spies.findFinancingPayments.mockResolvedValue([buildPayment()]);
    spies.findFinancingItems.mockResolvedValue([
      { ...buildItem(FinanceInboxStatus.OPEN), financingId: 'financing-2' },
    ]);

    const states = await setup.load([buildFinancing(), other], '2027-01-15');

    expect(spies.findFinancingPayments).toHaveBeenCalledTimes(1);
    expect(spies.findFinancingItems).toHaveBeenCalledWith(
      ['financing-1', 'financing-2'],
      '2027-01-01',
    );
    expect(states[0].schedule.months[0].settled).toBe(true);
    expect(states[0].item).toBeUndefined();
    expect(states[1].item?.financingId).toBe('financing-2');
    await expect(setup.load([], '2027-01-15')).resolves.toEqual([]);
  });
});

describe('scheduleOf', () => {
  it('SHOULD turn extra rows into extra payments and events into schedule events', () => {
    const schedule = scheduleOf(
      buildFinancing(),
      [
        buildPayment(),
        buildPayment({
          amount: 160400,
          eventId: 'e1',
          mode: 'REDUCE_TERM',
          month: null,
          transactionId: 't2',
        }),
        buildPayment({ eventId: null, month: null, transactionId: 't3' }),
      ],
      [
        buildEvent({ id: 'e2', installments: 10, kind: 'TERM_CHANGE' }),
        buildEvent({ balance: 100, id: 'e3', kind: 'BALANCE_ADJUSTMENT' }),
        buildEvent({ id: 'e1', kind: 'EXTRA_PAYMENT' }),
      ],
      '2027-01',
    );

    expect(schedule.months[0].paid?.extra).toBe(160400);
    expect(schedule.months[0].adjustments).toHaveLength(1);
  });
});

describe('sync', () => {
  it('SHOULD create the item of the current month with its description, date and month', async () => {
    await setup.sync(buildFinancing(), '2027-01-15');

    expect(spies.createInboxItem).toHaveBeenCalledWith(
      expect.objectContaining({
        accountId: 'account-1',
        amount: 219600,
        categoryId: 'category-1',
        date: '2027-01-05',
        description: 'Car · parcela 1 de 25',
        financingId: 'financing-1',
        month: '2027-01-01',
        source: 'FINANCING',
      }),
    );
  });

  it('SHOULD number a financing that started before the current month (AC 4 text)', async () => {
    await setup.sync(buildFinancing(), '2027-03-02', 'en-US');

    expect(spies.createInboxItem).toHaveBeenCalledWith(
      expect.objectContaining({ description: 'Car · installment 3 of 25' }),
    );
  });

  it('SHOULD create nothing before the first installment month', async () => {
    await setup.sync(buildFinancing({ startMonth: '2027-06' }), '2027-01-15');

    expect(spies.createInboxItem).not.toHaveBeenCalled();
  });

  it('SHOULD not create a second item when the month already has one, whatever its status', async () => {
    spies.findFinancingItems.mockResolvedValue([buildItem(FinanceInboxStatus.DISCARDED)]);
    await setup.sync(buildFinancing(), '2027-01-15');
    spies.findFinancingItems.mockResolvedValue([buildItem(FinanceInboxStatus.RECORDED)]);
    await setup.sync(buildFinancing(), '2027-01-15');

    expect(spies.createInboxItem).not.toHaveBeenCalled();
    expect(spies.updateInboxItem).not.toHaveBeenCalled();
    expect(spies.deleteInboxItem).not.toHaveBeenCalled();
  });

  it('SHOULD recalculate the open item keeping its language', async () => {
    spies.findFinancingItems.mockResolvedValue([
      buildItem(FinanceInboxStatus.OPEN, 'Car · installment 1 of 25'),
    ]);

    await setup.sync(buildFinancing({ rateValue: 2 }), '2027-01-15');

    expect(spies.updateInboxItem).toHaveBeenCalledWith(
      'item-1',
      expect.objectContaining({ amount: 160000 + 80000, description: 'Car · installment 1 of 25' }),
    );
  });

  it('SHOULD delete the open item once the installment is recorded elsewhere', async () => {
    spies.findFinancingItems.mockResolvedValue([buildItem(FinanceInboxStatus.OPEN)]);
    spies.findFinancingPayments.mockResolvedValue([buildPayment()]);

    await setup.sync(buildFinancing(), '2027-01-15');

    expect(spies.deleteInboxItem).toHaveBeenCalledWith('item-1');
  });

  it('SHOULD keep the open item when only an extra payment was made', async () => {
    spies.findFinancingItems.mockResolvedValue([buildItem(FinanceInboxStatus.OPEN)]);
    spies.findFinancingPayments.mockResolvedValue([
      buildPayment({ amount: 1000000, eventId: 'e1', month: null, transactionId: 't2' }),
    ]);

    await setup.sync(buildFinancing(), '2027-01-15');

    expect(spies.deleteInboxItem).not.toHaveBeenCalled();
    expect(spies.updateInboxItem).toHaveBeenCalled();
  });

  it('SHOULD delete the open item of an archived financing AND create none', async () => {
    spies.findFinancingItems.mockResolvedValue([buildItem(FinanceInboxStatus.OPEN)]);
    await setup.sync(buildFinancing({ archivedAt: new Date() }), '2027-01-15');
    expect(spies.deleteInboxItem).toHaveBeenCalledWith('item-1');

    spies.findFinancingItems.mockResolvedValue([]);
    await setup.sync(buildFinancing({ archivedAt: new Date() }), '2027-01-15');
    expect(spies.createInboxItem).not.toHaveBeenCalled();
  });

  it('SHOULD return the open item that exists afterwards', async () => {
    const state = await setup.sync(buildFinancing(), '2027-01-15');

    expect(state.item?.status).toBe('OPEN');
  });
});

describe('fixed installment (spec 171)', () => {
  it('SHOULD bring R$ 3.000,00 every month, described with the projected total (AC 3)', async () => {
    await setup.sync(buildFixedFinancing(), '2027-01-15');

    expect(spies.createInboxItem).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 300000, description: 'Apartment · parcela 1 de 87' }),
    );
  });

  it('SHOULD bring the remainder in the last month (AC 3)', async () => {
    spies.findFinancingPayments.mockResolvedValue(
      Array.from({ length: 86 }, (_, index) =>
        buildPayment({
          amount: 300000,
          month: `${2027 + Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`,
          transactionId: `t${index}`,
        }),
      ),
    );

    await setup.sync(buildFixedFinancing(), '2034-03-02');

    expect(spies.createInboxItem).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 77102, description: 'Apartment · parcela 87 de 87' }),
    );
  });

  it('SHOULD keep the amount and shrink the total after paying more (AC 4)', async () => {
    spies.findFinancingPayments.mockResolvedValue([
      buildPayment({ amount: 350000, month: '2027-01' }),
    ]);

    await setup.sync(buildFixedFinancing(), '2027-02-05');

    expect(spies.createInboxItem).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 300000, description: 'Apartment · parcela 2 de 86' }),
    );
  });

  it('SHOULD use the amount of a payment change on the open item (AC 8)', async () => {
    spies.findFinancingEvents.mockResolvedValue([
      buildEvent({ installmentAmount: 350000, installments: null, kind: 'PAYMENT_CHANGE' }),
    ]);

    await setup.sync(buildFixedFinancing(), '2027-01-15');

    expect(spies.createInboxItem).toHaveBeenCalledWith(expect.objectContaining({ amount: 350000 }));
  });
});
