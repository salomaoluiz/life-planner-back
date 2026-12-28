import { routineRepositorySpies } from '@finance/domain/entity/mocks/RoutineLink.fixture';

import { GetRoutineExpenseTotalsUseCase } from './index';

const repository = routineRepositorySpies();
let setup: GetRoutineExpenseTotalsUseCase;

beforeEach(() => {
  jest.resetAllMocks();
  repository.findTotals.mockResolvedValue({ buckets: [], foreign: [] });
  setup = new GetRoutineExpenseTotalsUseCase(repository as never);
});

describe('GetRoutineExpenseTotalsUseCase (spec 187 FR 14-15)', () => {
  it('SHOULD read ONE statement from the first day of the 12 month window to the end of the current month', async () => {
    await setup.execute({
      currentMonth: '2026-12',
      month: '2026-12',
      routineId: 'routine-1',
      today: '2026-12-25',
    });

    expect(repository.findTotals).toHaveBeenCalledTimes(1);
    expect(repository.findTotals).toHaveBeenCalledWith({
      from: '2026-01-01',
      routineId: 'routine-1',
      to: '2026-12-31',
      today: '2026-12-25',
    });
  });

  it('SHOULD start at the selected month WHEN it is 24 months back', async () => {
    await setup.execute({
      currentMonth: '2026-02',
      month: '2024-02',
      routineId: 'routine-1',
      today: '2026-02-10',
    });

    expect(repository.findTotals).toHaveBeenCalledWith(
      expect.objectContaining({ from: '2024-02-01', to: '2026-02-28' }),
    );
  });

  it('SHOULD return the raw buckets and foreign rows untouched', async () => {
    const answer = {
      buckets: [{ count: 2, happened: true, month: '2026-12', signed: 500, taskId: null }],
      foreign: [],
    };

    repository.findTotals.mockResolvedValue(answer);

    await expect(
      setup.execute({
        currentMonth: '2026-12',
        month: '2026-12',
        routineId: 'r',
        today: '2026-12-25',
      }),
    ).resolves.toBe(answer);
  });
});
