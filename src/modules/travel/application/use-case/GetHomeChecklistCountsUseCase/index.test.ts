import { checklistSpies, setup } from './index.mocks';

describe('GetHomeChecklistCountsUseCase', () => {
  it('SHOULD read every trip in one call AND give zeros to a trip without items', async () => {
    checklistSpies.countsForTrips.mockResolvedValue(
      new Map([['t-1', { done: 5, late: 2, nextDue: '2026-12-12', total: 12 }]]),
    );

    const counts = await setup.execute({ today: '2026-12-08', tripIds: ['t-1', 't-2'] });

    expect(counts.get('t-1')).toEqual({ done: 5, late: 2, nextDue: '2026-12-12', total: 12 });
    expect(counts.get('t-2')).toEqual({ done: 0, late: 0, nextDue: null, total: 0 });
    expect(checklistSpies.countsForTrips).toHaveBeenCalledTimes(1);
  });
});
