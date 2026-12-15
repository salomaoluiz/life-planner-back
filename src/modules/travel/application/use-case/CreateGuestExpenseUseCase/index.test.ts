import { TripShareMode, TripTravelerKind } from '@travel/domain/enum';

import { owners, setup, spies, splitSpies, tripFixture } from './index.mocks';

const share = {
  mode: TripShareMode.EQUAL,
  people: [
    { amount: null, travelerId: 'tr-1', weight: null },
    { amount: null, travelerId: 'tr-2', weight: null },
  ],
};
const base = {
  accessibleOwners: owners,
  amount: 12000,
  categoryAllowed: true,
  categoryId: null,
  currency: 'BRL',
  date: '2027-04-14',
  description: ' Winery tour ',
  fx: null,
  notes: null,
  paidByTravelerId: 'tr-2',
  share,
  tripId: 'trip-1',
  userId: 'user-1',
};

describe('execute', () => {
  it('SHOULD record a BRL expense paid by a guest with its share', async () => {
    splitSpies.countGuestExpenses.mockResolvedValue(0);
    splitSpies.createGuestExpense.mockResolvedValue({ id: 'ge-1' });

    await expect(setup.execute(base)).resolves.toEqual({ id: 'ge-1' });
    expect(splitSpies.createGuestExpense).toHaveBeenCalledWith(
      'trip-1',
      expect.objectContaining({
        amount: 12000,
        amountBrl: 12000,
        description: 'Winery tour',
        fxRate: null,
        paidByTravelerId: 'tr-2',
      }),
      share,
      'user-1',
    );
  });

  it('SHOULD store the rate and the BRL amount of a trip-currency expense', async () => {
    spies.findById.mockResolvedValue(tripFixture({ currency: 'USD' }));
    splitSpies.countGuestExpenses.mockResolvedValue(0);
    splitSpies.createGuestExpense.mockResolvedValue({ id: 'ge-1' });

    await setup.execute({
      ...base,
      amount: 190000,
      currency: 'USD',
      fx: { amountBrl: 10500, rate: '0.05526316', source: 'AWESOMEAPI' },
    });

    expect(splitSpies.createGuestExpense.mock.calls[0][1]).toEqual(
      expect.objectContaining({
        amount: 190000,
        amountBrl: 10500,
        currency: 'USD',
        fxRate: '0.05526316',
        fxRateSource: 'AWESOMEAPI',
      }),
    );
  });

  it.each([
    ['a member as payer', { paidByTravelerId: 'tr-1' }, 'GUEST_EXPENSE_PAYER_NOT_GUEST'],
    [
      'a currency that is not the trip one',
      { amount: 5, currency: 'EUR' },
      'CURRENCY_NOT_SUPPORTED',
    ],
    [
      'a category that is not allowed',
      { categoryAllowed: false, categoryId: 'cat' },
      'CATEGORY_NOT_ALLOWED',
    ],
    [
      'amounts that do not close',
      {
        share: {
          mode: TripShareMode.AMOUNTS,
          people: [{ amount: 1, travelerId: 'tr-1', weight: null }],
        },
      },
      'SHARE_AMOUNTS_MISMATCH',
    ],
  ])('SHOULD refuse %s', async (_label, patch, code) => {
    splitSpies.countGuestExpenses.mockResolvedValue(0);

    await expect(setup.execute({ ...base, ...patch })).rejects.toMatchObject({
      response: { code },
    });
    expect(splitSpies.createGuestExpense).not.toHaveBeenCalled();
  });

  it('SHOULD refuse a foreign currency with no rate', async () => {
    spies.findById.mockResolvedValue(tripFixture({ currency: 'USD' }));

    await expect(setup.execute({ ...base, currency: 'USD' })).rejects.toMatchObject({
      response: { code: 'FX_RATE_REQUIRED' },
    });
  });

  it('SHOULD refuse the 501st expense', async () => {
    splitSpies.countGuestExpenses.mockResolvedValue(500);

    await expect(setup.execute(base)).rejects.toMatchObject({
      response: { code: 'GUEST_EXPENSE_LIMIT' },
    });
  });

  it('SHOULD refuse a payer that is a former member who became a guest only when it is a guest', async () => {
    const trip = tripFixture();

    spies.findById.mockResolvedValue({
      ...trip,
      travelers: trip.travelers.map((traveler) => ({ ...traveler, kind: TripTravelerKind.MEMBER })),
    });

    await expect(setup.execute(base)).rejects.toMatchObject({
      response: { code: 'SPLIT_NOT_AVAILABLE' },
    });
  });
});
