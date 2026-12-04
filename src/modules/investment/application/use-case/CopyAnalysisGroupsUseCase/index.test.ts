import { groupFixture } from '@investment/domain/entity/mocks/analysis.fixture';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { setup, spies } from './index.mocks';

const owners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { owner: OwnerType.FAMILY, ownerId: 'fam-1' },
  { archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-archived' },
];
const input = {
  accessibleOwners: owners,
  fromOwnerId: 'user-1',
  locale: 'en-US' as const,
  toOwnerId: 'fam-1',
};
const source = [groupFixture({ id: 'a', name: 'Brick' }), groupFixture({ id: 'b', name: 'Paper' })];

beforeEach(() => {
  spies.findGroups.mockImplementation(async (access) =>
    access.ownerId === 'user-1' ? source : [groupFixture({ id: 'x', name: 'brick' })],
  );
  spies.createGroups.mockResolvedValue([groupFixture()]);
});

describe('CopyAnalysisGroupsUseCase', () => {
  it('SHOULD copy every group with its questions, suffixing a name that exists', async () => {
    await setup.execute(input);

    expect(spies.createGroups).toHaveBeenCalledWith(
      owners[1],
      [
        expect.objectContaining({
          name: 'Brick (copy)',
          questions: [
            { hint: null, text: 'Question 1' },
            { hint: 'hint', text: 'Question 2' },
          ],
        }),
        expect.objectContaining({ name: 'Paper' }),
      ],
      false,
    );
  });

  it('SHOULD copy only the chosen groups AND answer 404 for one that is not in the source', async () => {
    await setup.execute({ ...input, applyDefaultsToExisting: true, groupIds: ['b'] });
    expect(spies.createGroups).toHaveBeenCalledWith(
      owners[1],
      [expect.objectContaining({ name: 'Paper' })],
      true,
    );

    await expect(setup.execute({ ...input, groupIds: ['zzz'] })).rejects.toMatchObject({
      status: 404,
    });
  });

  it('SHOULD write nothing WHEN the source has no group', async () => {
    spies.findGroups.mockResolvedValue([]);

    expect(await setup.execute(input)).toEqual([]);
    expect(spies.createGroups).not.toHaveBeenCalled();
  });

  it('SHOULD answer 403 for an unreadable source or target, 422 for an archived target or the limit', async () => {
    await expect(setup.execute({ ...input, fromOwnerId: 'nobody' })).rejects.toMatchObject({
      status: 403,
    });
    await expect(setup.execute({ ...input, toOwnerId: 'nobody' })).rejects.toMatchObject({
      status: 403,
    });
    await expect(setup.execute({ ...input, toOwnerId: 'fam-archived' })).rejects.toMatchObject({
      status: 422,
    });

    spies.findGroups.mockResolvedValue(
      Array.from({ length: 50 }, (_, index) =>
        groupFixture({ id: `g${index}`, name: `G${index}` }),
      ),
    );
    await expect(setup.execute(input)).rejects.toMatchObject({
      response: { code: 'MATRIX_GROUP_LIMIT' },
    });
  });
});
