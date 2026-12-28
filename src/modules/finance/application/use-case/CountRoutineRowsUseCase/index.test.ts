import { routineRepositorySpies } from '@finance/domain/entity/mocks/RoutineLink.fixture';

import { CountRoutineRowsUseCase } from './index';

const repository = routineRepositorySpies();
let setup: CountRoutineRowsUseCase;

beforeEach(() => {
  jest.resetAllMocks();
  setup = new CountRoutineRowsUseCase(repository as never);
});

describe('CountRoutineRowsUseCase (spec 187)', () => {
  it('SHOULD return the total and the count per task from ONE read', async () => {
    repository.countRows.mockResolvedValue({ byTask: new Map([['task-1', 2]]), total: 3 });

    await expect(setup.execute({ routineId: 'routine-1' })).resolves.toEqual({
      byTask: { 'task-1': 2 },
      total: 3,
    });
    expect(repository.countRows).toHaveBeenCalledTimes(1);
    expect(repository.countRows).toHaveBeenCalledWith('routine-1');
  });

  it('SHOULD return zero and no task WHEN nothing is linked', async () => {
    repository.countRows.mockResolvedValue({ byTask: new Map(), total: 0 });

    await expect(setup.execute({ routineId: 'routine-1' })).resolves.toEqual({
      byTask: {},
      total: 0,
    });
  });
});
