import { NotFoundException } from '@nestjs/common';

import { TripShareMode } from '@travel/domain/enum';

import { owners, setup, splitSpies } from './index.mocks';

const stored = { id: 'ge-1', tripId: 'trip-1' };
const fields = {
  amount: 9000,
  categoryAllowed: true,
  categoryId: null,
  currency: 'BRL',
  date: '2027-04-14',
  description: 'Tour',
  fx: null,
  notes: null,
  paidByTravelerId: 'tr-2',
  share: null,
};
const base = { accessibleOwners: owners, fields, id: 'ge-1', userId: 'user-1' };
const people = [
  { amount: null, travelerId: 'tr-1', weight: null },
  { amount: null, travelerId: 'tr-2', weight: null },
];

describe('execute', () => {
  it('SHOULD keep the stored share when the PATCH sends none', async () => {
    splitSpies.findGuestExpense.mockResolvedValue(stored);
    splitSpies.findShares.mockResolvedValue([
      { mode: TripShareMode.EQUAL, people, target: { id: 'ge-1', kind: 'GUEST_EXPENSE' } },
    ]);
    splitSpies.updateGuestExpense.mockResolvedValue({ id: 'ge-1' });

    await setup.execute(base);

    expect(splitSpies.updateGuestExpense).toHaveBeenCalledWith(
      'ge-1',
      expect.objectContaining({ amount: 9000 }),
      null,
      'user-1',
    );
  });

  it('SHOULD replace the share when the PATCH sends one', async () => {
    splitSpies.findGuestExpense.mockResolvedValue(stored);
    splitSpies.updateGuestExpense.mockResolvedValue({ id: 'ge-1' });

    const share = { mode: TripShareMode.EQUAL, people };

    await setup.execute({ ...base, fields: { ...fields, share } });

    expect(splitSpies.updateGuestExpense.mock.calls[0][2]).toEqual(share);
  });

  it('SHOULD answer 404 for an unknown expense AND for one with no stored share', async () => {
    splitSpies.findGuestExpense.mockResolvedValue(null);
    await expect(setup.execute(base)).rejects.toBeInstanceOf(NotFoundException);

    splitSpies.findGuestExpense.mockResolvedValue(stored);
    await expect(setup.execute(base)).rejects.toBeInstanceOf(NotFoundException);
  });
});
