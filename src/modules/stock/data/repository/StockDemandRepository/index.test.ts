import { Test } from '@nestjs/testing';

import { StockDemandRepository } from './index';

const datasource = { replaceForSources: jest.fn() };

async function setup(): Promise<StockDemandRepository> {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [StockDemandRepository, { provide: 'IStockDemandDatasource', useValue: datasource }],
  }).compile();

  return module.get(StockDemandRepository);
}

describe('StockDemandRepository', () => {
  it('SHOULD map the sources and rows to the datasource columns AND the touched ids back', async () => {
    const repository = await setup();

    datasource.replaceForSources.mockResolvedValue({ touched_item_ids: ['i-1'] });

    await expect(
      repository.replaceForSources([{ sourceId: 't-1', sourceType: 'ROUTINE_TASK' }], [
        {
          dailyQuantity: 0.5,
          itemId: 'i-1',
          sourceId: 't-1',
          sourceType: 'ROUTINE_TASK',
          unit: 'KILOGRAM',
          until: null,
        },
      ] as never),
    ).resolves.toEqual({ touchedItemIds: ['i-1'] });

    expect(datasource.replaceForSources).toHaveBeenCalledWith(
      [{ source_id: 't-1', source_type: 'ROUTINE_TASK' }],
      [
        {
          daily_quantity: 0.5,
          item_id: 'i-1',
          source_id: 't-1',
          source_type: 'ROUTINE_TASK',
          unit: 'KILOGRAM',
          until: null,
        },
      ],
    );
  });
});
