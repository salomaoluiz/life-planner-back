import { groupFixture } from '@investment/domain/entity/mocks/analysis.fixture';
import { AnalysisGroupKind, InvestmentAssetClass } from '@investment/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { setup, spies } from './index.mocks';

const owners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-archived' },
];
const input = {
  accessibleOwners: owners,
  classes: [{ assetClass: InvestmentAssetClass.BR_REIT, isDefault: true }],
  kind: AnalysisGroupKind.WEIGHTED,
  name: '  Brick  ',
  ownerId: 'user-1',
  questions: [{ hint: ' ', text: ' Vacancy is low ' }, { text: 'Good tenants' }],
  weight: 2,
};

beforeEach(() => {
  spies.findGroups.mockResolvedValue([]);
  spies.createGroups.mockImplementation(async (_owner, groups) => [
    groupFixture({ name: groups[0].name }),
  ]);
});

describe('CreateAnalysisGroupUseCase', () => {
  it('SHOULD create the trimmed group with its classes AND questions', async () => {
    const group = await setup.execute({ ...input, applyDefaultToExisting: true });

    expect(group.name).toBe('Brick');
    expect(spies.createGroups).toHaveBeenCalledWith(
      owners[0],
      [
        {
          classes: input.classes,
          kind: 'WEIGHTED',
          name: 'Brick',
          questions: [
            { hint: null, text: 'Vacancy is low' },
            { hint: null, text: 'Good tenants' },
          ],
          weight: 2,
        },
      ],
      true,
    );
  });

  it('SHOULD drop the weight of an eliminatory group', async () => {
    await setup.execute({ ...input, kind: AnalysisGroupKind.ELIMINATORY, weight: 5 });

    expect(spies.createGroups).toHaveBeenCalledWith(
      owners[0],
      [expect.objectContaining({ weight: null })],
      false,
    );
  });

  it('SHOULD answer 400 for a weighted group without weight AND for a missing name or question', async () => {
    await expect(setup.execute({ ...input, weight: undefined })).rejects.toMatchObject({
      status: 400,
    });
    await expect(setup.execute({ ...input, name: ' ' })).rejects.toMatchObject({ status: 400 });
    await expect(setup.execute({ ...input, questions: [] })).rejects.toMatchObject({
      status: 400,
    });
  });

  it('SHOULD answer 409 on a name in use (ignoring case) AND 422 over the limits', async () => {
    spies.findGroups.mockResolvedValueOnce([groupFixture({ name: 'BRICK' })]);
    await expect(setup.execute(input)).rejects.toMatchObject({
      response: { code: 'MATRIX_GROUP_NAME_IN_USE' },
      status: 409,
    });

    spies.findGroups.mockResolvedValueOnce(
      Array.from({ length: 50 }, (_, index) =>
        groupFixture({ id: `g${index}`, name: `G${index}` }),
      ),
    );
    await expect(setup.execute(input)).rejects.toMatchObject({
      response: { code: 'MATRIX_GROUP_LIMIT' },
      status: 422,
    });

    await expect(
      setup.execute({
        ...input,
        questions: Array.from({ length: 41 }, (_, index) => ({ text: `Q${index}` })),
      }),
    ).rejects.toMatchObject({ response: { code: 'MATRIX_QUESTION_LIMIT' }, status: 422 });
  });

  it('SHOULD answer 403 for an unreadable owner AND 422 for an archived family', async () => {
    await expect(setup.execute({ ...input, ownerId: 'nobody' })).rejects.toMatchObject({
      status: 403,
    });
    await expect(setup.execute({ ...input, ownerId: 'fam-archived' })).rejects.toMatchObject({
      status: 422,
    });
    expect(spies.createGroups).not.toHaveBeenCalled();
  });
});
