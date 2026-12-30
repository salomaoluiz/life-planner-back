import { setup, swaps } from './index.mocks';

const now = new Date('2026-12-23T12:00:00.000Z');

describe('FilterOpenSwapRequestsUseCase', () => {
  it('SHOULD return the ids that are still OPEN and not expired', async () => {
    swaps.findOpenIds.mockResolvedValue(['a']);

    await expect(setup.execute({ ids: ['a', 'b'], now })).resolves.toEqual(['a']);
    expect(swaps.findOpenIds).toHaveBeenCalledWith(['a', 'b'], now);
  });

  it('SHOULD make no query for an empty input', async () => {
    await expect(setup.execute({ ids: [], now })).resolves.toEqual([]);
    expect(swaps.findOpenIds).not.toHaveBeenCalled();
  });
});
