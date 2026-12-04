import { groupFixture } from '@investment/domain/entity/mocks/analysis.fixture';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { setup, spies } from './index.mocks';

const owners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-archived' },
];
const input = {
  accessibleOwners: owners,
  keys: ['BRICK_REITS', 'REIT_ELIMINATORY'],
  locale: 'pt-BR' as const,
  ownerId: 'user-1',
};

beforeEach(() => {
  spies.findGroups.mockResolvedValue([]);
  spies.createGroups.mockResolvedValue([groupFixture()]);
});

describe('ImportMatrixTemplateUseCase', () => {
  it('SHOULD create the chosen groups in the chosen locale AND link the defaults by default', async () => {
    await setup.execute(input);

    expect(spies.createGroups).toHaveBeenCalledWith(
      owners[0],
      [
        expect.objectContaining({ name: 'FIIs de tijolo', weight: 1 }),
        expect.objectContaining({
          kind: 'ELIMINATORY',
          name: 'Eliminatório de FIIs',
          weight: null,
        }),
      ],
      true,
    );
  });

  it('SHOULD add the copy suffix of the locale to a name that exists', async () => {
    spies.findGroups.mockResolvedValue([groupFixture({ name: 'FIIs de tijolo' })]);

    await setup.execute({ ...input, applyDefaultsToExisting: false });

    expect(spies.createGroups).toHaveBeenCalledWith(
      owners[0],
      [expect.objectContaining({ name: 'FIIs de tijolo (cópia)' }), expect.anything()],
      false,
    );
  });

  it('SHOULD answer 400 for an unknown key, 422 over the limit AND the owner errors', async () => {
    await expect(setup.execute({ ...input, keys: ['NOPE'] })).rejects.toMatchObject({
      status: 400,
    });

    spies.findGroups.mockResolvedValue(
      Array.from({ length: 49 }, (_, index) =>
        groupFixture({ id: `g${index}`, name: `G${index}` }),
      ),
    );
    await expect(setup.execute(input)).rejects.toMatchObject({
      response: { code: 'MATRIX_GROUP_LIMIT' },
      status: 422,
    });
    await expect(setup.execute({ ...input, ownerId: 'nobody' })).rejects.toMatchObject({
      status: 403,
    });
    await expect(setup.execute({ ...input, ownerId: 'fam-archived' })).rejects.toMatchObject({
      status: 422,
    });
  });
});
