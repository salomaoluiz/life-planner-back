import { compile, harness } from '../commentHarness.mocks';
import { CountRoutineCommentsUseCase } from './index';

describe('CountRoutineCommentsUseCase', () => {
  it('SHOULD count the routines in ONE call AND skip the read without routines', async () => {
    const useCase = await compile(CountRoutineCommentsUseCase);
    const totals = new Map([['r1', { routine: 2, tasks: new Map([['t1', 2]]) }]]);

    harness.comments.countByRoutines.mockResolvedValue(totals);

    expect(await useCase.execute({ routineIds: ['r1'] })).toBe(totals);
    expect((await useCase.execute({ routineIds: [] })).size).toBe(0);
    expect(harness.comments.countByRoutines).toHaveBeenCalledTimes(1);
  });
});
