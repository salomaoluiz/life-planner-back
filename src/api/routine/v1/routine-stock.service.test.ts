import { Test } from '@nestjs/testing';

import { RoutineStockService } from '@api/routine/v1/routine-stock.service';
import { GetTasksStockDemandsUseCase } from '@routine/application/use-case/GetTasksStockDemandsUseCase';
import { RelinkStockItemsUseCase } from '@routine/application/use-case/RelinkStockItemsUseCase';
import { ConsumeForRoutineMarkUseCase } from '@stock/application/use-case/ConsumeForRoutineMarkUseCase';
import { FindItemsByNameKeysUseCase } from '@stock/application/use-case/FindItemsByNameKeysUseCase';
import { GetItemsStockSnapshotUseCase } from '@stock/application/use-case/GetItemsStockSnapshotUseCase';
import { RevertRoutineConsumptionUseCase } from '@stock/application/use-case/RevertRoutineConsumptionUseCase';
import { SetScheduledDemandsUseCase } from '@stock/application/use-case/SetScheduledDemandsUseCase';

const owners = [{ owner: 'USER' as never, ownerId: 'user-1' }];
const spies = {
  consume: jest.fn(),
  demands: jest.fn(),
  findKeys: jest.fn(),
  relink: jest.fn(),
  revert: jest.fn(),
  setDemands: jest.fn(),
  snapshot: jest.fn(),
};
const stock = {
  consumes: [{ itemId: 'item-1', linkUnit: 'kilogram' as const, quantity: 0.2 }],
  gestureId: '0b0c4a5a-6f29-4a7e-9a9f-0d3f8a1c2b3d' as null | string,
  links: [],
  mode: 'AUTO' as never,
  revertGestureId: null as null | string,
  skipped: [],
};

async function setup(): Promise<RoutineStockService> {
  jest.resetAllMocks();
  spies.snapshot.mockResolvedValue([
    { description: 'Dog food', id: 'item-1', owner: 'USER', ownerId: 'user-1', unit: 'kilogram' },
  ]);

  const module = await Test.createTestingModule({
    providers: [
      RoutineStockService,
      { provide: ConsumeForRoutineMarkUseCase, useValue: { execute: spies.consume } },
      { provide: FindItemsByNameKeysUseCase, useValue: { execute: spies.findKeys } },
      { provide: GetItemsStockSnapshotUseCase, useValue: { execute: spies.snapshot } },
      { provide: GetTasksStockDemandsUseCase, useValue: { execute: spies.demands } },
      { provide: RelinkStockItemsUseCase, useValue: { execute: spies.relink } },
      { provide: RevertRoutineConsumptionUseCase, useValue: { execute: spies.revert } },
      { provide: SetScheduledDemandsUseCase, useValue: { execute: spies.setDemands } },
    ],
  }).compile();

  return module.get(RoutineStockService);
}

describe('RoutineStockService', () => {
  const args = {
    accessibleOwners: owners,
    markId: 'mark-1',
    taskId: 'task-1',
    today: '2026-12-21',
    userId: 'user-1',
  };

  it('SHOULD consume the plan under the gesture AND call nothing when there is nothing to do', async () => {
    const service = await setup();

    spies.consume.mockResolvedValue({ results: [{ itemId: 'item-1' }] });

    await expect(service.applyMark({ ...args, stock })).resolves.toEqual({
      restored: null,
      results: [{ itemId: 'item-1' }],
    });
    expect(spies.consume).toHaveBeenCalledWith(
      expect.objectContaining({
        gestureId: stock.gestureId,
        items: [{ itemId: 'item-1', linkUnit: 'kilogram', quantity: 0.2 }],
        routineMarkId: 'mark-1',
        routineTaskId: 'task-1',
      }),
    );

    spies.consume.mockClear();
    await expect(
      service.applyMark({ ...args, stock: { ...stock, consumes: [], gestureId: null } }),
    ).resolves.toEqual({ restored: null, results: [] });
    expect(spies.consume).not.toHaveBeenCalled();
    expect(spies.revert).not.toHaveBeenCalled();
  });

  it('SHOULD revert the stored gesture and report what came back', async () => {
    const service = await setup();

    spies.revert.mockResolvedValue({ restored: [{ itemId: 'item-1', quantity: 0.2 }] });

    const result = await service.applyMark({
      ...args,
      stock: { ...stock, consumes: [], gestureId: null, revertGestureId: 'gesture-9' },
    });

    expect(spies.revert).toHaveBeenCalledWith({ accessibleOwners: owners, gestureId: 'gesture-9' });
    expect(result.restored).toEqual([{ itemId: 'item-1', quantity: 0.2 }]);
  });

  it('SHOULD read facts only when the body carries stockItems', async () => {
    const service = await setup();

    await expect(service.facts({ name: 'A' }, owners)).resolves.toBeUndefined();
    expect(spies.snapshot).not.toHaveBeenCalled();

    const facts = await service.facts({ stockItems: [{ itemId: 'item-1' }, 'bad', null] }, owners);

    expect(spies.snapshot).toHaveBeenCalledWith({ accessibleOwners: owners, itemIds: ['item-1'] });
    expect(facts).toEqual(
      new Map([['item-1', { owner: 'USER', ownerId: 'user-1', unit: 'kilogram' }]]),
    );
    await expect(service.facts({ stockItems: [] }, owners)).resolves.toEqual(new Map());
  });

  it('SHOULD batch the snapshot of every linked item AND skip it without links', async () => {
    const service = await setup();
    const link = { itemId: 'item-1', position: 0, quantity: 1, unit: 'unit' as const };

    await service.snapshots([{ stockLinks: [] }], owners);
    expect(spies.snapshot).not.toHaveBeenCalled();

    const result = await service.snapshots(
      [{ stockLinks: [link] }, { stockLinks: [link] }],
      owners,
    );

    expect(spies.snapshot).toHaveBeenCalledTimes(1);
    expect(spies.snapshot).toHaveBeenCalledWith({ accessibleOwners: owners, itemIds: ['item-1'] });
    expect([...result.keys()]).toEqual(['item-1']);
  });

  it('SHOULD replace the demand of the tasks with what the routine says now', async () => {
    const service = await setup();

    await service.syncDemands([], '2026-12-21');
    expect(spies.demands).not.toHaveBeenCalled();

    spies.demands.mockResolvedValue({
      rows: [
        {
          dailyQuantity: 0.2,
          itemId: 'item-1',
          sourceId: 't1',
          sourceType: 'ROUTINE_TASK',
          unit: 'kilogram',
          until: null,
        },
      ],
      sources: [{ sourceId: 't1', sourceType: 'ROUTINE_TASK' }],
    });
    await service.syncDemands(['t1', 't1'], '2026-12-21');

    expect(spies.demands).toHaveBeenCalledWith({ taskIds: ['t1'], today: '2026-12-21' });
    expect(spies.setDemands).toHaveBeenCalledWith({
      rows: [expect.objectContaining({ itemId: 'item-1', unit: 'kilogram' })],
      sources: [{ sourceId: 't1', sourceType: 'ROUTINE_TASK' }],
    });
  });

  it('SHOULD relink by name through the closures over the stock use cases', async () => {
    const service = await setup();
    const target = { owner: 'FAMILY' as never, ownerId: 'fam-1' };

    spies.relink.mockImplementation(async (input) => {
      await expect(input.describeItems(['item-1'])).resolves.toEqual(
        new Map([['item-1', 'Dog food']]),
      );
      await input.findCandidates(['Dog food'], target);

      return { cleared: [{ itemName: 'Dog food', taskId: 't1', taskName: 'Feed' }] };
    });
    spies.findKeys.mockResolvedValue([]);

    await expect(
      service.relink({ accessibleOwners: owners, routineId: 'r1', targetOwner: target }),
    ).resolves.toEqual([{ itemName: 'Dog food', taskId: 't1', taskName: 'Feed' }]);
    expect(spies.findKeys).toHaveBeenCalledWith({
      names: ['Dog food'],
      owner: 'FAMILY',
      ownerId: 'fam-1',
    });
  });

  it('SHOULD revert a gesture on its own', async () => {
    const service = await setup();

    await service.revert('gesture-1', owners);

    expect(spies.revert).toHaveBeenCalledWith({ accessibleOwners: owners, gestureId: 'gesture-1' });
  });
});
