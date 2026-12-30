import { setup, swaps } from './index.mocks';

describe('CleanupSwapRequestsUseCase', () => {
  it('SHOULD delete the requests resolved more than 90 days ago and return how many', async () => {
    swaps.deleteResolvedBefore.mockResolvedValue(3);

    await expect(setup.execute({ now: new Date('2026-12-23T03:00:00.000Z') })).resolves.toBe(3);
    expect(swaps.deleteResolvedBefore).toHaveBeenCalledWith(new Date('2026-09-24T03:00:00.000Z'));
  });
});
