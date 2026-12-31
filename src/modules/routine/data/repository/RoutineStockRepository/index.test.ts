import { Test } from '@nestjs/testing';

import { Prisma } from '@db/client';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { RoutineStockRepository } from './index';

const datasource = {
  countByItems: jest.fn(),
  deleteLinks: jest.fn(),
  deleteLinksByItemAndOwnerMismatch: jest.fn(),
  findDemandTasks: jest.fn(),
  findLinksByItems: jest.fn(),
  findMarkLabels: jest.fn(),
  findTaskLinks: jest.fn(),
  moveLinks: jest.fn(),
  replaceLinks: jest.fn(),
};
const frequency = {
  frequency_interval: 1,
  frequency_kind: 'INTERVAL',
  frequency_unit: 'DAY',
  times_per_week: null,
  weekdays: null,
};
const link = {
  item_id: 'i-1',
  position: 0,
  quantity: new Prisma.Decimal('0.2'),
  unit: 'kilogram',
};

async function setup(): Promise<RoutineStockRepository> {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [
      RoutineStockRepository,
      { provide: 'IRoutineStockDatasource', useValue: datasource },
    ],
  }).compile();

  return module.get(RoutineStockRepository);
}

describe('RoutineStockRepository', () => {
  it('SHOULD count the links per item as a map', async () => {
    const repository = await setup();

    datasource.countByItems.mockResolvedValue([{ count: 2, itemId: 'i-1' }]);

    await expect(repository.countByItems(['i-1'])).resolves.toEqual(new Map([['i-1', 2]]));
  });

  it('SHOULD pass the link writes through to the datasource', async () => {
    const repository = await setup();
    const removed = [{ taskId: 't-1', taskName: 'Feed' }];

    datasource.deleteLinksByItemAndOwnerMismatch.mockResolvedValue(removed);

    await repository.deleteLinks([{ itemId: 'i-1', taskId: 't-1' }]);
    await repository.moveLinks([
      { fromItemId: 'i-1', taskId: 't-1', toItemId: 'i-2', unit: 'kilogram' },
    ]);
    await repository.replaceLinks('t-1', [
      { itemId: 'i-1', position: 0, quantity: 1, unit: 'kilogram' },
    ]);

    await expect(
      repository.deleteLinksByItemAndOwnerMismatch('i-1', OwnerType.USER, 'u-1'),
    ).resolves.toBe(removed);

    expect(datasource.deleteLinks).toHaveBeenCalledWith([{ itemId: 'i-1', taskId: 't-1' }]);
    expect(datasource.moveLinks).toHaveBeenCalledTimes(1);
    expect(datasource.replaceLinks).toHaveBeenCalledWith('t-1', expect.any(Array));
  });

  it('SHOULD map the demand tasks with the archive flags AND a null or dated end', async () => {
    const repository = await setup();
    const task = {
      ...frequency,
      archived_at: null,
      end_date: new Date('2026-12-31T00:00:00.000Z'),
      id: 't-1',
      routine: { archived_at: new Date('2026-12-01T00:00:00.000Z') },
      stock_items: [link],
    };

    datasource.findDemandTasks.mockResolvedValue([
      task,
      {
        ...task,
        archived_at: new Date(),
        end_date: null,
        id: 't-2',
        routine: { archived_at: null },
      },
    ]);

    const [first, second] = await repository.findDemandTasks(['t-1', 't-2']);

    expect(first).toEqual(
      expect.objectContaining({
        endDate: '2026-12-31',
        links: [{ itemId: 'i-1', position: 0, quantity: 0.2, unit: 'kilogram' }],
        routineArchived: true,
        taskArchived: false,
        taskId: 't-1',
      }),
    );
    expect(second).toEqual(
      expect.objectContaining({ endDate: null, routineArchived: false, taskArchived: true }),
    );
  });

  it('SHOULD map the links of an item with their routine and task', async () => {
    const repository = await setup();

    datasource.findLinksByItems.mockResolvedValue([
      {
        ...link,
        task: {
          ...frequency,
          archived_at: null,
          id: 't-1',
          name: 'Feed',
          routine: {
            archived_at: null,
            color: '#B45309',
            id: 'r-1',
            name: 'Pet',
            owner: 'USER',
            owner_id: 'u-1',
          },
        },
      },
    ]);

    await expect(repository.findLinksByItems(['i-1'])).resolves.toEqual([
      expect.objectContaining({
        itemId: 'i-1',
        ownerId: 'u-1',
        ownerType: 'USER',
        quantity: 0.2,
        routineArchived: false,
        routineId: 'r-1',
        routineName: 'Pet',
        taskArchived: false,
        taskId: 't-1',
        taskName: 'Feed',
        unit: 'kilogram',
      }),
    ]);
  });

  it('SHOULD map the mark labels AND the task links', async () => {
    const repository = await setup();

    datasource.findMarkLabels.mockResolvedValue([
      {
        done_by_id: 'u-1',
        due_date: new Date('2026-12-24T00:00:00.000Z'),
        id: 'm-1',
        task: { id: 't-1', name: 'Feed', routine_id: 'r-1' },
      },
    ]);
    datasource.findTaskLinks.mockResolvedValue([{ ...link, task_id: 't-1' }]);

    await expect(repository.findMarkLabels(['m-1'])).resolves.toEqual([
      {
        doneById: 'u-1',
        dueDate: '2026-12-24',
        markId: 'm-1',
        routineId: 'r-1',
        taskId: 't-1',
        taskName: 'Feed',
      },
    ]);
    await expect(repository.findTaskLinks(['t-1'])).resolves.toEqual([
      { itemId: 'i-1', position: 0, quantity: 0.2, taskId: 't-1', unit: 'kilogram' },
    ]);
  });
});
