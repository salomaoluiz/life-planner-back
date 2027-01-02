import { compile, harness } from '@routine/application/use-case/pointsHarness.mocks';

import { DeleteRoutinePointsByFamilyUseCase } from './index';

describe('DeleteRoutinePointsByFamilyUseCase', () => {
  it('SHOULD purge the points data of the family', async () => {
    const setup = await compile(DeleteRoutinePointsByFamilyUseCase);

    await setup.execute({ familyId: 'fam-1' });

    expect(harness.points.deleteByFamily).toHaveBeenCalledWith('fam-1');
  });
});
