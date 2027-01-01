import { mocks, setup } from './index.mocks';

describe('EndManagedRecurrencesUseCase', () => {
  it('SHOULD end the series of the tasks with the reason AND tell the gate of their owners', async () => {
    await expect(setup.execute({ reason: 'PLAN_REMOVED', taskIds: ['task-1'] })).resolves.toEqual({
      ended: 1,
    });

    expect(mocks.recurrenceRepository.endManaged).toHaveBeenCalledWith({
      reason: 'PLAN_REMOVED',
      release: false,
      routineIds: [],
      taskIds: ['task-1'],
    });
    expect(mocks.gate.invalidate).toHaveBeenCalledWith(['user-id']);
  });

  it('SHOULD pass release and the routines through (before a delete)', async () => {
    await setup.execute({ reason: 'ROUTINE_ARCHIVED', release: true, routineIds: ['routine-1'] });

    expect(mocks.recurrenceRepository.endManaged).toHaveBeenCalledWith({
      reason: 'ROUTINE_ARCHIVED',
      release: true,
      routineIds: ['routine-1'],
      taskIds: [],
    });
  });

  it('SHOULD leave the gate alone WHEN nothing was ended AND refuse an unknown reason', async () => {
    mocks.recurrenceRepository.endManaged.mockResolvedValue({ ended: 0, ownerIds: [] });

    await expect(
      setup.execute({ reason: 'OWNER_MOVED', routineIds: ['routine-1'] }),
    ).resolves.toEqual({
      ended: 0,
    });
    expect(mocks.gate.invalidate).not.toHaveBeenCalled();
    await expect(setup.execute({ reason: 'BAD' as never })).rejects.toThrow();
  });
});
