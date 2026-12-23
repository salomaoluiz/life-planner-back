import { setup, spies } from './index.mocks';

describe('RemoveRoutineAssigneesByMemberUseCase', () => {
  it('SHOULD delete the assignee rows of the member on the family AND return how many', async () => {
    spies.deleteAssigneesByMember.mockResolvedValue(4);

    await expect(setup.execute({ familyId: 'fam-1', userId: 'user-2' })).resolves.toBe(4);
    expect(spies.deleteAssigneesByMember).toHaveBeenCalledWith('fam-1', 'user-2');
  });

  it('SHOULD answer 400 for a missing user', async () => {
    await expect(setup.execute({ familyId: 'fam-1', userId: '' })).rejects.toMatchObject({
      status: 400,
    });
  });
});
