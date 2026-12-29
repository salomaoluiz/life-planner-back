import { setup, spies } from './index.mocks';

describe('CountMarksUseCase', () => {
  it('SHOULD return the routine total AND the count per task', async () => {
    spies.countByRoutine.mockResolvedValue(5);
    spies.countByTasks.mockResolvedValue(
      new Map([
        ['t-1', 3],
        ['t-2', 2],
      ]),
    );

    const counts = await setup.execute({ routineId: 'r-1' });

    expect(counts.routine).toBe(5);
    expect(counts.tasks.get('t-1')).toBe(3);
    expect(spies.countByRoutine).toHaveBeenCalledWith('r-1');
    expect(spies.countByTasks).toHaveBeenCalledWith('r-1');
  });

  it('SHOULD refuse an empty routine id', async () => {
    await expect(setup.execute({ routineId: '' })).rejects.toBeDefined();
  });
});
