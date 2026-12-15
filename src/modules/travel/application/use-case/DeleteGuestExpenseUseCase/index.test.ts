import { NotFoundException } from '@nestjs/common';

import { owners, setup, splitSpies } from './index.mocks';

describe('execute', () => {
  it('SHOULD delete the expense of a trip the caller can write', async () => {
    splitSpies.findGuestExpense.mockResolvedValue({ id: 'ge-1', tripId: 'trip-1' });

    await setup.execute({ accessibleOwners: owners, id: 'ge-1' });

    expect(splitSpies.deleteGuestExpense).toHaveBeenCalledWith('ge-1');
  });

  it('SHOULD answer 404 for an unknown expense', async () => {
    splitSpies.findGuestExpense.mockResolvedValue(null);

    await expect(setup.execute({ accessibleOwners: owners, id: 'x' })).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
