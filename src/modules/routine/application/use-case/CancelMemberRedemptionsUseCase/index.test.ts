import { compile, harness } from '@routine/application/use-case/pointsHarness.mocks';

import { CancelMemberRedemptionsUseCase } from './index';

describe('CancelMemberRedemptionsUseCase', () => {
  it('SHOULD cancel only the open requests of that member in that family AND return how many', async () => {
    const setup = await compile(CancelMemberRedemptionsUseCase);
    const now = new Date('2027-01-02T12:00:00.000Z');

    harness.points.cancelOpenByMember.mockResolvedValue(2);

    await expect(setup.execute({ familyId: 'fam-1', now, userId: 'user-2' })).resolves.toBe(2);
    expect(harness.points.cancelOpenByMember).toHaveBeenCalledWith('fam-1', 'user-2', now);
  });
});
