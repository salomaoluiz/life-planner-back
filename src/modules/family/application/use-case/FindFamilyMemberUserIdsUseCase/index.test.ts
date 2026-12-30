import { mocks, setup } from './index.mocks';

describe('FindFamilyMemberUserIdsUseCase', () => {
  it('SHOULD group the joined users by family in ONE read', async () => {
    mocks.familyMemberRepository.findJoinedUserIds.mockResolvedValue([
      { familyId: 'f1', userId: 'a' },
      { familyId: 'f2', userId: 'c' },
      { familyId: 'f1', userId: 'b' },
    ]);

    const result = await setup.execute({ familyIds: ['f1', 'f2', 'f1'] });

    expect(result).toEqual(
      new Map([
        ['f1', ['a', 'b']],
        ['f2', ['c']],
      ]),
    );
    expect(mocks.familyMemberRepository.findJoinedUserIds).toHaveBeenCalledTimes(1);
    expect(mocks.familyMemberRepository.findJoinedUserIds).toHaveBeenCalledWith(['f1', 'f2']);
  });

  it('SHOULD NOT query without family ids', async () => {
    await expect(setup.execute({ familyIds: [] })).resolves.toEqual(new Map());
    expect(mocks.familyMemberRepository.findJoinedUserIds).not.toHaveBeenCalled();
  });
});
