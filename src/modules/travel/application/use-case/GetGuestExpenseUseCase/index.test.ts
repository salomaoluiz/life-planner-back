import { NotFoundException } from '@nestjs/common';

import { owners, setup, splitSpies } from './index.mocks';

describe('execute', () => {
  it('SHOULD return the expense with its share', async () => {
    splitSpies.findGuestExpense.mockResolvedValue({ id: 'ge-1', tripId: 'trip-1' });
    splitSpies.findShares.mockResolvedValue([
      { target: { id: 'ge-1' } },
      { target: { id: 'other' } },
    ]);

    await expect(setup.execute({ accessibleOwners: owners, id: 'ge-1' })).resolves.toEqual({
      expense: { id: 'ge-1', tripId: 'trip-1' },
      share: { target: { id: 'ge-1' } },
    });
  });

  it('SHOULD answer null share when there is none AND 404 for an unknown expense', async () => {
    splitSpies.findGuestExpense.mockResolvedValue({ id: 'ge-1', tripId: 'trip-1' });
    await expect(setup.execute({ accessibleOwners: owners, id: 'ge-1' })).resolves.toEqual(
      expect.objectContaining({ share: null }),
    );

    splitSpies.findGuestExpense.mockResolvedValue(null);
    await expect(setup.execute({ accessibleOwners: owners, id: 'x' })).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
