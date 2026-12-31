import { build, stockRepositoryMock } from '@stock/application/mocks/stock.mocks';
import { StockUnits } from '@stock/domain/entity/StockEntity';

import { SetScheduledDemandsUseCase } from './index';

const stock = stockRepositoryMock();
const demand = { replaceForSources: jest.fn() };
let setup: SetScheduledDemandsUseCase;
const row = {
  dailyQuantity: 0.2,
  itemId: 'a',
  sourceId: 'task',
  sourceType: 'ROUTINE_TASK' as const,
  unit: StockUnits.KILOGRAM,
  until: null,
};

beforeEach(async () => {
  jest.clearAllMocks();
  setup = await build(SetScheduledDemandsUseCase, [
    { provide: 'IStockDemandRepository', useValue: demand },
    { provide: 'IStockRepository', useValue: stock },
  ]);
});

describe('execute', () => {
  it('SHOULD replace the rows once and recompute the union of the touched items once', async () => {
    demand.replaceForSources.mockResolvedValue({ touchedItemIds: ['a', 'old'] });

    await setup.execute({
      rows: [row],
      sources: [{ sourceId: 'task', sourceType: 'ROUTINE_TASK' }],
    });

    expect(demand.replaceForSources).toHaveBeenCalledTimes(1);
    expect(demand.replaceForSources).toHaveBeenCalledWith(
      [{ sourceId: 'task', sourceType: 'ROUTINE_TASK' }],
      [row],
    );
    expect(stock.refreshForecasts).toHaveBeenCalledTimes(1);
    expect(stock.refreshForecasts).toHaveBeenCalledWith(['a', 'old'], expect.any(Date));
  });

  it('SHOULD not recompute WHEN no item was touched', async () => {
    demand.replaceForSources.mockResolvedValue({ touchedItemIds: [] });

    await setup.execute({ rows: [], sources: [{ sourceId: 'task', sourceType: 'ROUTINE_TASK' }] });

    expect(stock.refreshForecasts).not.toHaveBeenCalled();
  });

  it('SHOULD do nothing WHEN there are no sources', async () => {
    await setup.execute({ rows: [], sources: [] });

    expect(demand.replaceForSources).not.toHaveBeenCalled();
  });
});
