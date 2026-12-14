import { noticeSpies, setup } from './index.mocks';

describe('CheckTripBudgetNoticesUseCase (spec 157 FR 18)', () => {
  it('SHOULD notify a crossing, store the state and stay quiet for the same state', async () => {
    noticeSpies.getBudgetStates.mockResolvedValue([
      { state: 'WARNING', tripId: 't1', userId: 'u2' },
    ]);

    const result = await setup.execute({
      observed: [{ state: 'WARNING', tripId: 't1', userIds: ['u1', 'u2'] }],
    });

    expect(result).toEqual([{ level: 'WARNING', tripId: 't1', userId: 'u1' }]);
    expect(noticeSpies.saveBudgetState).toHaveBeenCalledTimes(1);
    expect(noticeSpies.saveBudgetState).toHaveBeenCalledWith('t1', 'u1', 'WARNING');
  });

  it('SHOULD reset the stored state when the budget goes back to OK', async () => {
    noticeSpies.getBudgetStates.mockResolvedValue([{ state: 'OVER', tripId: 't1', userId: 'u1' }]);

    await expect(
      setup.execute({ observed: [{ state: 'NONE', tripId: 't1', userIds: ['u1'] }] }),
    ).resolves.toEqual([]);
    expect(noticeSpies.saveBudgetState).toHaveBeenCalledWith('t1', 'u1', 'OK');
  });

  it('SHOULD read nothing without observed trips', async () => {
    await expect(setup.execute({ observed: [] })).resolves.toEqual([]);
    expect(noticeSpies.getBudgetStates).not.toHaveBeenCalled();
  });
});
