import { groupFixture } from '@investment/domain/entity/mocks/analysis.fixture';
import { AnalysisGroupKind, InvestmentAssetClass } from '@investment/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { setup, spies } from './index.mocks';

const owners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-archived' },
];
const base = { accessibleOwners: owners, id: 'group-1' };

beforeEach(() => {
  spies.findGroupById.mockResolvedValue(groupFixture());
  spies.findGroups.mockResolvedValue([groupFixture()]);
  spies.updateGroup.mockImplementation(async () => ({
    group: groupFixture(),
    removedFromAssets: 3,
  }));
});

describe('UpdateAnalysisGroupUseCase', () => {
  it('SHOULD patch only what was sent AND return the removed count', async () => {
    const result = await setup.execute({ ...base, name: ' Renamed ' });

    expect(result.removedFromAssets).toBe(3);
    expect(spies.updateGroup).toHaveBeenCalledWith(
      'group-1',
      expect.objectContaining({ archived: undefined, name: 'Renamed', weight: undefined }),
      false,
    );
  });

  it('SHOULD keep the same name without a uniqueness read AND refuse a name used by another group', async () => {
    await setup.execute({ ...base, name: 'fundamental' });
    expect(spies.findGroups).not.toHaveBeenCalled();

    spies.findGroups.mockResolvedValue([groupFixture({ id: 'other', name: 'Taken' })]);
    await expect(setup.execute({ ...base, name: 'taken' })).rejects.toMatchObject({
      response: { code: 'MATRIX_GROUP_NAME_IN_USE' },
      status: 409,
    });
  });

  it('SHOULD check name and limit again WHEN an archived group is reactivated', async () => {
    spies.findGroupById.mockResolvedValue(groupFixture({ archivedAt: new Date() }));
    spies.findGroups.mockResolvedValue([groupFixture({ id: 'other' })]);
    await expect(setup.execute({ ...base, archived: false })).rejects.toMatchObject({
      status: 409,
    });

    spies.findGroups.mockResolvedValue(
      Array.from({ length: 50 }, (_, index) =>
        groupFixture({ id: `g${index}`, name: `G${index}` }),
      ),
    );
    await expect(setup.execute({ ...base, archived: false })).rejects.toMatchObject({
      response: { code: 'MATRIX_GROUP_LIMIT' },
    });

    spies.findGroups.mockResolvedValue([]);
    await setup.execute({ ...base, archived: false });
    expect(spies.updateGroup).toHaveBeenCalledWith(
      'group-1',
      expect.objectContaining({ archived: false }),
      false,
    );
  });

  it('SHOULD clear the weight WHEN the group becomes eliminatory AND require one WHEN weighted', async () => {
    await setup.execute({ ...base, kind: AnalysisGroupKind.ELIMINATORY });
    expect(spies.updateGroup).toHaveBeenLastCalledWith(
      'group-1',
      expect.objectContaining({ kind: 'ELIMINATORY', weight: null }),
      false,
    );

    spies.findGroupById.mockResolvedValue(
      groupFixture({ kind: AnalysisGroupKind.ELIMINATORY, weight: null }),
    );
    await expect(
      setup.execute({ ...base, kind: AnalysisGroupKind.WEIGHTED }),
    ).rejects.toMatchObject({
      status: 400,
    });
  });

  it('SHOULD pass the classes AND the apply flag', async () => {
    await setup.execute({
      ...base,
      applyDefaultToExisting: true,
      classes: [{ assetClass: InvestmentAssetClass.BR_REIT, isDefault: true }],
    });

    expect(spies.updateGroup).toHaveBeenCalledWith(
      'group-1',
      expect.objectContaining({ classes: [{ assetClass: 'BR_REIT', isDefault: true }] }),
      true,
    );
  });

  it('SHOULD validate the question list (own ids, at most 40)', async () => {
    await setup.execute({ ...base, questions: [{ id: 'q-1', text: 'Kept' }, { text: 'New' }] });
    expect(spies.updateGroup).toHaveBeenCalledWith(
      'group-1',
      expect.objectContaining({
        questions: [
          { hint: null, id: 'q-1', text: 'Kept' },
          { hint: null, id: undefined, text: 'New' },
        ],
      }),
      false,
    );

    await expect(
      setup.execute({ ...base, questions: [{ id: 'foreign', text: 'X' }] }),
    ).rejects.toMatchObject({ response: { code: 'MATRIX_QUESTION_NOT_LINKED' }, status: 422 });
    await expect(
      setup.execute({
        ...base,
        questions: Array.from({ length: 41 }, (_, index) => ({ text: `Q${index}` })),
      }),
    ).rejects.toMatchObject({ response: { code: 'MATRIX_QUESTION_LIMIT' } });
  });

  it('SHOULD answer 404 for a missing or unreadable group AND 422 for an archived family', async () => {
    spies.findGroupById.mockResolvedValueOnce(undefined);
    await expect(setup.execute({ ...base, name: 'X' })).rejects.toMatchObject({ status: 404 });

    spies.findGroupById.mockResolvedValueOnce(groupFixture({ ownerId: 'nobody' }));
    await expect(setup.execute({ ...base, name: 'X' })).rejects.toMatchObject({ status: 404 });

    spies.findGroupById.mockResolvedValueOnce(
      groupFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-archived' }),
    );
    await expect(setup.execute({ ...base, name: 'X' })).rejects.toMatchObject({ status: 422 });
  });
});
