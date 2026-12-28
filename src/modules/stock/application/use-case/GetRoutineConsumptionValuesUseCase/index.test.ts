import { build, stockRepositoryMock } from '@stock/application/mocks/stock.mocks';

import { GetRoutineConsumptionValuesUseCase } from './index';

const stock = stockRepositoryMock();
const range = { from: '2025-12-01', timeZone: 'America/Sao_Paulo', to: '2026-12-31' };
let setup: GetRoutineConsumptionValuesUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  setup = await build(GetRoutineConsumptionValuesUseCase, [
    { provide: 'IStockRepository', useValue: stock },
  ]);
});

describe('GetRoutineConsumptionValuesUseCase (spec 187 FR 16)', () => {
  it('SHOULD read the groups of the tasks in ONE call', async () => {
    const groups = [
      { currency: 'BRL', month: '2026-12', noValueCount: 1, valueCents: 724 },
      { currency: 'USD', month: '2026-12', noValueCount: 0, valueCents: 100 },
    ];

    stock.findRoutineConsumptionValues.mockResolvedValue(groups);

    await expect(setup.execute({ ...range, taskIds: ['t1', 't2'] })).resolves.toEqual({ groups });
    expect(stock.findRoutineConsumptionValues).toHaveBeenCalledTimes(1);
    expect(stock.findRoutineConsumptionValues).toHaveBeenCalledWith({
      ...range,
      taskIds: ['t1', 't2'],
    });
  });

  it('SHOULD not read WHEN the routine has no task', async () => {
    await expect(setup.execute({ ...range, taskIds: [] })).resolves.toEqual({ groups: [] });
    expect(stock.findRoutineConsumptionValues).not.toHaveBeenCalled();
  });
});
