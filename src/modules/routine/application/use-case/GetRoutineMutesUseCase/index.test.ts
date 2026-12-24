import { setup, spies } from './index.mocks';

describe('GetRoutineMutesUseCase', () => {
  it('SHOULD read the mutes of the routines in ONE query without duplicates', async () => {
    spies.findMutes.mockResolvedValue(new Set(['r1|u1']));

    await expect(setup.execute({ routineIds: ['r1', 'r2', 'r1'] })).resolves.toEqual(
      new Set(['r1|u1']),
    );
    expect(spies.findMutes).toHaveBeenCalledTimes(1);
    expect(spies.findMutes).toHaveBeenCalledWith(['r1', 'r2']);
  });

  it('SHOULD NOT query without routine ids', async () => {
    await expect(setup.execute({ routineIds: [] })).resolves.toEqual(new Set());
    expect(spies.findMutes).not.toHaveBeenCalled();
  });
});
