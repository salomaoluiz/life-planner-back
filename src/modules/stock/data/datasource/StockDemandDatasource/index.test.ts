import { Prisma } from '@db/client';

import { order, setup, spies } from './index.mocks';

const source = { source_id: 'task-1', source_type: 'ROUTINE_TASK' };
const row = {
  daily_quantity: 0.0285714,
  item_id: 'item-a',
  source_id: 'task-1',
  source_type: 'ROUTINE_TASK',
  unit: 'kilogram',
  until: null,
};
function text(call: unknown[]): string {
  return (call[0] as Prisma.Sql).sql;
}

describe('StockDemandDatasource', () => {
  it('SHOULD read once, delete the rows that left and upsert the new ones (1 read + 2 writes)', async () => {
    const datasource = await setup();

    spies.queryRaw.mockResolvedValue([{ item_id: 'item-old' }, { item_id: 'item-a' }]);
    spies.executeRaw.mockResolvedValue(1);

    const result = await datasource.replaceForSources([source], [row]);

    expect(order).toEqual(['read', 'write', 'write']);
    expect(text(spies.executeRaw.mock.calls[0])).toContain('DELETE FROM "stock_scheduled_demands"');
    expect(text(spies.executeRaw.mock.calls[0])).toContain('NOT IN');
    expect(text(spies.executeRaw.mock.calls[1])).toContain(
      'ON CONFLICT ("item_id", "source_type", "source_id") DO UPDATE',
    );
    expect(result.touched_item_ids.sort()).toEqual(['item-a', 'item-old']);
  });

  it('SHOULD only delete when there are no rows AND report the old items as touched', async () => {
    const datasource = await setup();

    spies.queryRaw.mockResolvedValue([{ item_id: 'item-old' }]);

    const result = await datasource.replaceForSources([source], []);

    expect(order).toEqual(['read', 'write']);
    expect(text(spies.executeRaw.mock.calls[0])).not.toContain('NOT IN');
    expect(result).toEqual({ touched_item_ids: ['item-old'] });
  });

  it('SHOULD be idempotent: the same call twice sends the same statements', async () => {
    const datasource = await setup();

    spies.queryRaw.mockResolvedValue([{ item_id: 'item-a' }]);
    await datasource.replaceForSources([source], [row]);

    const first = spies.executeRaw.mock.calls.map(text);

    spies.executeRaw.mockClear();
    await datasource.replaceForSources([source], [row]);

    expect(spies.executeRaw.mock.calls.map(text)).toEqual(first);
  });

  it('SHOULD not touch the database without sources', async () => {
    const datasource = await setup();

    await expect(datasource.replaceForSources([], [])).resolves.toEqual({ touched_item_ids: [] });
    expect(order).toEqual([]);
  });
});
