import { NotFoundException } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { budgetSpies, owners, setup, spies, tripFixture } from './index.mocks';

describe('execute', () => {
  it('SHOULD return the trips in the order asked for with their budgets, reading each once', async () => {
    spies.findByIds.mockResolvedValue([tripFixture({ id: 'b' }), tripFixture({ id: 'a' })]);
    budgetSpies.findByTripIds.mockResolvedValue([{ lines: [], tripId: 'a' }]);

    const result = await setup.execute({ accessibleOwners: owners, ids: ['a', 'b'] });

    expect(result.trips.map((trip) => trip.id)).toEqual(['a', 'b']);
    expect(result.budgets).toEqual({ a: { lines: [], tripId: 'a' } });
    expect(spies.findByIds).toHaveBeenCalledTimes(1);
    expect(budgetSpies.findByTripIds).toHaveBeenCalledTimes(1);
  });

  it('SHOULD answer 404 WHEN an id is missing OR belongs to an owner the caller cannot read', async () => {
    spies.findByIds.mockResolvedValue([
      tripFixture({ id: 'a' }),
      tripFixture({ id: 'b', owner: OwnerType.FAMILY, ownerId: 'other-family' }),
    ]);

    await expect(setup.execute({ accessibleOwners: owners, ids: ['a', 'b'] })).rejects.toThrow(
      NotFoundException,
    );
    await expect(setup.execute({ accessibleOwners: owners, ids: ['a', 'zzz'] })).rejects.toThrow(
      NotFoundException,
    );
  });

  it('SHOULD refuse fewer than 2 AND more than 4 different ids', async () => {
    await expect(setup.execute({ accessibleOwners: owners, ids: ['a'] })).rejects.toThrow();
    await expect(setup.execute({ accessibleOwners: owners, ids: ['a', 'a'] })).rejects.toThrow();
    await expect(
      setup.execute({ accessibleOwners: owners, ids: ['a', 'b', 'c', 'd', 'e'] }),
    ).rejects.toThrow();
  });
});
