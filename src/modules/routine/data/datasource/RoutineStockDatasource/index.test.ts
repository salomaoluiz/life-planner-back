import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { order, setup, spies } from './index.mocks';

describe('RoutineStockDatasource', () => {
  it('SHOULD delete the links BEFORE creating the new list with positions 0..n-1', async () => {
    const datasource = await setup();

    await datasource.replaceLinks('task-1', [
      { itemId: 'item-a', position: 0, quantity: 0.2, unit: 'kilogram' },
      { itemId: 'item-b', position: 1, quantity: 2, unit: 'unit' },
    ]);

    expect(order).toEqual(['deleteMany', 'createMany']);
    expect(spies.linkDeleteMany).toHaveBeenCalledWith({ where: { task_id: 'task-1' } });
    expect(spies.linkCreateMany).toHaveBeenCalledWith({
      data: [
        { item_id: 'item-a', position: 0, quantity: 0.2, task_id: 'task-1', unit: 'kilogram' },
        { item_id: 'item-b', position: 1, quantity: 2, task_id: 'task-1', unit: 'unit' },
      ],
    });
  });

  it('SHOULD only delete when the new list is empty', async () => {
    const datasource = await setup();

    await datasource.replaceLinks('task-1', []);

    expect(order).toEqual(['deleteMany']);
    expect(spies.linkCreateMany).not.toHaveBeenCalled();
  });

  it('SHOULD read the links of the items with the task and routine in ONE statement', async () => {
    const datasource = await setup();

    spies.linkFindMany.mockResolvedValue([{ item_id: 'item-a' }]);

    await expect(datasource.findLinksByItems(['item-a'])).resolves.toEqual([{ item_id: 'item-a' }]);
    expect(spies.linkFindMany).toHaveBeenCalledTimes(1);
    expect(spies.linkFindMany.mock.calls[0][0]).toMatchObject({
      include: { task: { select: { routine: { select: { owner: true, owner_id: true } } } } },
      where: { item_id: { in: ['item-a'] } },
    });
  });

  it('SHOULD not touch the database for an empty id list', async () => {
    const datasource = await setup();

    await expect(datasource.findLinksByItems([])).resolves.toEqual([]);
    await expect(datasource.countByItems([])).resolves.toEqual([]);
    await expect(datasource.findMarkLabels([])).resolves.toEqual([]);
    await expect(datasource.findTaskLinks([])).resolves.toEqual([]);
    await datasource.deleteLinks([]);

    expect(order).toEqual([]);
    expect(spies.linkFindMany).not.toHaveBeenCalled();
    expect(spies.linkGroupBy).not.toHaveBeenCalled();
    expect(spies.markFindMany).not.toHaveBeenCalled();
  });

  it('SHOULD count only ACTIVE tasks of active routines, grouped by item', async () => {
    const datasource = await setup();

    spies.linkGroupBy.mockResolvedValue([{ _count: { _all: 2 }, item_id: 'item-a' }]);

    await expect(datasource.countByItems(['item-a'])).resolves.toEqual([
      { count: 2, itemId: 'item-a' },
    ]);
    expect(spies.linkGroupBy).toHaveBeenCalledTimes(1);
    expect(spies.linkGroupBy.mock.calls[0][0].where).toEqual({
      item_id: { in: ['item-a'] },
      task: { archived_at: null, routine: { archived_at: null } },
    });
  });

  it('SHOULD read the mark labels in ONE statement', async () => {
    const datasource = await setup();

    spies.markFindMany.mockResolvedValue([{ id: 'mark-1' }]);

    await expect(datasource.findMarkLabels(['mark-1', 'mark-2'])).resolves.toEqual([
      { id: 'mark-1' },
    ]);
    expect(spies.markFindMany).toHaveBeenCalledTimes(1);
    expect(spies.markFindMany.mock.calls[0][0].where).toEqual({
      id: { in: ['mark-1', 'mark-2'] },
    });
  });

  it('SHOULD delete the links of an item whose routine has another owner and name the tasks', async () => {
    const datasource = await setup();

    spies.linkFindMany.mockResolvedValue([{ task: { id: 't1', name: 'Coffee' } }]);

    await expect(
      datasource.deleteLinksByItemAndOwnerMismatch('item-a', OwnerType.FAMILY, 'fam-1'),
    ).resolves.toEqual([{ taskId: 't1', taskName: 'Coffee' }]);
    expect(spies.linkFindMany.mock.calls[0][0].where).toEqual({
      item_id: 'item-a',
      task: { routine: { OR: [{ owner: { not: 'FAMILY' } }, { owner_id: { not: 'fam-1' } }] } },
    });
    expect(spies.linkDeleteMany).toHaveBeenCalledWith({
      where: { item_id: 'item-a', task_id: { in: ['t1'] } },
    });
  });

  it('SHOULD not delete when no link has another owner', async () => {
    const datasource = await setup();

    spies.linkFindMany.mockResolvedValue([]);

    await expect(
      datasource.deleteLinksByItemAndOwnerMismatch('item-a', OwnerType.USER, 'u1'),
    ).resolves.toEqual([]);
    expect(spies.linkDeleteMany).not.toHaveBeenCalled();
  });

  it('SHOULD delete the listed pairs in one statement AND move links with the new unit', async () => {
    const datasource = await setup();

    await datasource.deleteLinks([
      { itemId: 'i1', taskId: 't1' },
      { itemId: 'i2', taskId: 't2' },
    ]);
    await datasource.moveLinks([{ fromItemId: 'i1', taskId: 't1', toItemId: 'i9', unit: 'liter' }]);

    expect(spies.linkDeleteMany).toHaveBeenCalledTimes(1);
    expect(spies.linkDeleteMany.mock.calls[0][0].where.OR).toHaveLength(2);
    expect(spies.linkUpdateMany).toHaveBeenCalledWith({
      data: { item_id: 'i9', unit: 'liter' },
      where: { item_id: 'i1', task_id: 't1' },
    });
  });

  it('SHOULD read the links of the tasks ordered by task and position', async () => {
    const datasource = await setup();

    spies.linkFindMany.mockResolvedValue([]);
    await datasource.findTaskLinks(['t1']);

    expect(spies.linkFindMany).toHaveBeenCalledWith({
      orderBy: [{ task_id: 'asc' }, { position: 'asc' }],
      where: { task_id: { in: ['t1'] } },
    });
  });

  it('SHOULD read the demand tasks in ONE statement and nothing without ids', async () => {
    const datasource = await setup();

    spies.taskFindMany.mockResolvedValue([{ id: 't1' }]);

    await expect(datasource.findDemandTasks([])).resolves.toEqual([]);
    await expect(datasource.findDemandTasks(['t1'])).resolves.toEqual([{ id: 't1' }]);
    expect(spies.taskFindMany).toHaveBeenCalledTimes(1);
    expect(spies.taskFindMany.mock.calls[0][0].where).toEqual({ id: { in: ['t1'] } });
    expect(spies.taskFindMany.mock.calls[0][0].select.stock_items).toEqual({
      orderBy: { position: 'asc' },
    });
  });
});
