import { routineRepositorySpies } from '@finance/domain/entity/mocks/RoutineLink.fixture';

import { UnlinkUserRowsFromFamilyRoutinesUseCase } from './index';

const repository = routineRepositorySpies();
let setup: UnlinkUserRowsFromFamilyRoutinesUseCase;

beforeEach(() => {
  jest.resetAllMocks();
  setup = new UnlinkUserRowsFromFamilyRoutinesUseCase(repository as never);
});

describe('UnlinkUserRowsFromFamilyRoutinesUseCase (spec 187 section 4)', () => {
  it('SHOULD unlink the leaver personal rows from the family routines and answer how many', async () => {
    repository.unlinkUserFromFamilyRoutines.mockResolvedValue(4);

    await expect(setup.execute({ familyId: 'fam-1', userId: 'user-2' })).resolves.toEqual({
      unlinked: 4,
    });
    expect(repository.unlinkUserFromFamilyRoutines).toHaveBeenCalledWith('user-2', 'fam-1');
  });
});
