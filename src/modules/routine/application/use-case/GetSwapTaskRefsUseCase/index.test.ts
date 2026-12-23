import { setup, swaps } from './index.mocks';

describe('GetSwapTaskRefsUseCase', () => {
  it('SHOULD read the refs of the distinct tasks with ONE call', async () => {
    const refs = new Map([
      [
        't1',
        {
          routineId: 'r1',
          routineName: 'House',
          taskId: 't1',
          taskName: 'Trash',
          time: { kind: 'ANY' as const },
          weight: 2,
        },
      ],
    ]);

    swaps.findTaskRefs.mockResolvedValue(refs);

    await expect(setup.execute({ taskIds: ['t1', 't1', 't2'] })).resolves.toBe(refs);
    expect(swaps.findTaskRefs).toHaveBeenCalledTimes(1);
    expect(swaps.findTaskRefs).toHaveBeenCalledWith(['t1', 't2']);
  });
});
