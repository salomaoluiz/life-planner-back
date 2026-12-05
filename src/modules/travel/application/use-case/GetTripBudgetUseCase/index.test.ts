import { NotFoundException } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { base, budgetSpies, setup, spies, tripFixture } from './index.mocks';

describe('GetTripBudgetUseCase', () => {
  it('SHOULD return the budget of a readable trip, or null when there is none', async () => {
    budgetSpies.findByTripId
      .mockResolvedValueOnce({ tripId: 'trip-1' })
      .mockResolvedValueOnce(null);

    await expect(setup.execute(base)).resolves.toMatchObject({
      budget: { tripId: 'trip-1' },
      readOnly: false,
    });
    await expect(setup.execute(base)).resolves.toMatchObject({ budget: null });
  });

  it('SHOULD flag an archived family as read only', async () => {
    spies.findById.mockResolvedValue(tripFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-1' }));
    budgetSpies.findByTripId.mockResolvedValue(null);

    const result = await setup.execute({
      ...base,
      accessibleOwners: [{ archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-1' }],
    });

    expect(result.readOnly).toBe(true);
  });

  it('SHOULD answer 404 for a trip the caller cannot read', async () => {
    spies.findById.mockResolvedValue(tripFixture({ ownerId: 'someone-else' }));

    await expect(setup.execute(base)).rejects.toBeInstanceOf(NotFoundException);
    expect(budgetSpies.findByTripId).not.toHaveBeenCalled();
  });
});
