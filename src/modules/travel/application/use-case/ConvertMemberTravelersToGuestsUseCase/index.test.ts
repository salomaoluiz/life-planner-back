import { noticeSpies, setup, spies } from './index.mocks';

describe('ConvertMemberTravelersToGuestsUseCase', () => {
  it('SHOULD convert the rows of the user in the family trips AND return how many', async () => {
    spies.convertMembersToGuests.mockResolvedValue(2);

    await expect(setup.execute({ familyId: 'fam-1', userId: 'user-1' })).resolves.toBe(2);
    expect(spies.convertMembersToGuests).toHaveBeenCalledWith('user-1', 'fam-1');
    expect(noticeSpies.deleteBudgetStatesOfMember).toHaveBeenCalledWith('user-1', 'fam-1');
  });

  it('SHOULD answer 400 for a missing user', async () => {
    await expect(setup.execute({ familyId: 'fam-1', userId: '' })).rejects.toMatchObject({
      status: 400,
    });
  });
});
