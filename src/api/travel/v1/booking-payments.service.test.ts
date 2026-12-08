import { BookingPaymentsService } from '@api/travel/v1/booking-payments.service';
import { bookingFixture } from '@travel/domain/entity/mocks/booking.fixture';
import { tripFixture } from '@travel/domain/entity/mocks/trip.fixture';
import { TripBookingStatus } from '@travel/domain/enum';

const rows = jest.fn();
const rates = jest.fn();
const setup = new BookingPaymentsService({ execute: rows } as never, { execute: rates } as never);
const owners = [{ owner: 'USER', ownerId: 'user-1' }] as never;
const line = {
  bookingId: 'book-1',
  currency: 'BRL',
  date: '2027-04-10',
  description: 'Deposit',
  groupId: 'g1',
  groupType: 'SINGLE',
  installmentCount: null,
  original: null,
  owner: 'USER',
  ownerId: 'user-1',
  projected: false,
  readOnly: false,
  rowId: 'r1',
  state: 'PAID',
  value: 228000,
};

beforeEach(() => {
  jest.resetAllMocks();
  rates.mockResolvedValue([]);
});

describe('BookingPaymentsService', () => {
  it('SHOULD read nothing WHEN there is no booking', async () => {
    const result = await setup.compute('user-1', owners, tripFixture(), [], '2027-04-01');

    expect(rows).not.toHaveBeenCalled();
    expect(result.payments.size).toBe(0);
  });

  it('SHOULD sum paid AND scheduled in BRL AND leave what is left', async () => {
    rows.mockResolvedValue([line, { ...line, rowId: 'r2', state: 'SCHEDULED', value: 10000 }]);

    const { money, payments } = await setup.compute(
      'user-1',
      owners,
      tripFixture(),
      [bookingFixture({ currency: 'BRL', totalAmount: 342000 })],
      '2027-04-01',
    );

    expect(payments.get('book-1')?.summary).toMatchObject({
      leftToPay: 104000,
      paid: 228000,
      scheduled: 10000,
    });
    expect(money.get('book-1')).toMatchObject({
      approx: false,
      leftToPayBrl: 104000,
      paidBrl: 228000,
      totalBrl: 342000,
    });
    expect(rates).toHaveBeenCalledWith({ needs: [] });
  });

  it('SHOULD convert through the stored rates AND mark the figure approximate', async () => {
    rows.mockResolvedValue([line]);
    rates.mockResolvedValue([
      { currency: 'EUR', date: '2027-04-10', rate: '6.000000' },
      { currency: 'EUR', date: '2027-04-01', rate: '6.000000' },
    ]);

    const { money, payments } = await setup.compute(
      'user-1',
      owners,
      tripFixture({ currency: 'EUR' }),
      [bookingFixture({ currency: 'EUR', totalAmount: 100000 })],
      '2027-04-01',
    );

    expect(payments.get('book-1')?.lines[0]).toMatchObject({ approx: true, valueInBooking: 38000 });
    expect(money.get('book-1')).toMatchObject({ approx: true, totalBrl: 600000 });
  });

  it('SHOULD hide Left to pay for a cancelled booking AND without a total', () => {
    const summary = { approx: false, count: 0, leftToPay: 100, paid: 0, scheduled: 0 };

    expect(
      setup.leftToPayOf(bookingFixture({ status: TripBookingStatus.CANCELLED }), summary),
    ).toBeUndefined();
    expect(setup.leftToPayOf(bookingFixture(), { ...summary, leftToPay: null })).toBeUndefined();
    expect(setup.leftToPayOf(bookingFixture(), summary)).toBe(100);
  });
});
