import { compile, harness } from '@routine/application/use-case/pointsHarness.mocks';

import { DeleteUserRedemptionsUseCase } from './index';

describe('DeleteUserRedemptionsUseCase', () => {
  it('SHOULD drop the open requests of the user AND return how many', async () => {
    const setup = await compile(DeleteUserRedemptionsUseCase);

    harness.points.deleteOpenByUser.mockResolvedValue(3);

    await expect(setup.execute({ userId: 'user-1' })).resolves.toBe(3);
    expect(harness.points.deleteOpenByUser).toHaveBeenCalledWith('user-1');
  });
});
