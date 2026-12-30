import { rotationOf, taskFixture } from '@routine/domain/entity/mocks/routine.fixture';

import { setup, spies, swaps } from './index.mocks';

describe('RemoveRoutineAssigneesByMemberUseCase', () => {
  it('SHOULD delete the assignee rows AND re-anchor the rotations, returning the sum', async () => {
    spies.deleteAssigneesByMember.mockResolvedValue(4);
    spies.reanchorRotationsOfMember.mockResolvedValue(2);

    await expect(
      setup.execute({ familyId: 'fam-1', today: '2026-12-23', userId: 'user-2' }),
    ).resolves.toBe(6);
    expect(spies.deleteAssigneesByMember).toHaveBeenCalledWith('fam-1', 'user-2');
    expect(spies.reanchorRotationsOfMember).toHaveBeenCalledWith(
      'fam-1',
      'user-2',
      expect.any(Function),
    );
  });

  it('SHOULD decide with the pure rule: the next person takes the turn of the leaver', async () => {
    spies.deleteAssigneesByMember.mockResolvedValue(0);
    spies.reanchorRotationsOfMember.mockResolvedValue(1);

    await setup.execute({ familyId: 'fam-1', today: '2026-12-23', userId: 'b' });

    const decide = spies.reanchorRotationsOfMember.mock.calls[0][2];
    const task = taskFixture({ rotation: rotationOf(['a', 'b', 'c']) });

    expect(decide(task)).toMatchObject({
      kind: 'ROTATION',
      memberIds: ['a', 'c'],
      startMemberId: 'c',
    });
    expect(decide(taskFixture())).toEqual({ kind: 'UNCHANGED' });
  });

  it('SHOULD answer 400 for a missing user or day', async () => {
    await expect(
      setup.execute({ familyId: 'fam-1', today: '2026-12-23', userId: '' }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      setup.execute({ familyId: 'fam-1', userId: 'user-2' } as never),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('SHOULD also cancel the OPEN requests of the member (MEMBER_LEFT), drop their dismissals AND the overrides to them, counting the rows (spec 177)', async () => {
    spies.deleteAssigneesByMember.mockResolvedValue(1);
    spies.reanchorRotationsOfMember.mockResolvedValue(1);
    swaps.cancelOpenForMember.mockResolvedValue(2);
    swaps.deleteDismissalsByUser.mockResolvedValue(3);
    swaps.deleteOverridesByUser.mockResolvedValue(4);

    await expect(
      setup.execute({ familyId: 'fam-1', today: '2026-12-23', userId: 'user-2' }),
    ).resolves.toBe(11);
    expect(swaps.cancelOpenForMember).toHaveBeenCalledWith('fam-1', 'user-2');
    expect(swaps.deleteDismissalsByUser).toHaveBeenCalledWith('fam-1', 'user-2');
    expect(swaps.deleteOverridesByUser).toHaveBeenCalledWith('fam-1', 'user-2');
  });
});
