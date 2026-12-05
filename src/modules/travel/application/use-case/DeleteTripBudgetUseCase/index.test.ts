import { NotFoundException, UnprocessableEntityException } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { base, budgetSpies, setup, spies, tripFixture } from './index.mocks';

describe('DeleteTripBudgetUseCase', () => {
  it('SHOULD delete the budget of the trip', async () => {
    budgetSpies.delete.mockResolvedValue(true);

    await setup.execute(base);

    expect(budgetSpies.delete).toHaveBeenCalledWith('trip-1');
  });

  it('SHOULD answer 404 WHEN the trip has no budget', async () => {
    budgetSpies.delete.mockResolvedValue(false);

    await expect(setup.execute(base)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('SHOULD refuse on an archived family (422) AND not delete', async () => {
    spies.findById.mockResolvedValue(tripFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-1' }));

    await expect(
      setup.execute({
        ...base,
        accessibleOwners: [{ archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-1' }],
      }),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(budgetSpies.delete).not.toHaveBeenCalled();
  });
});
