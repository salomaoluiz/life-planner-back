import { taskFixture } from '@routine/domain/entity/mocks/routine.fixture';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { setup, spies, stockSpies } from './index.mocks';

const targetOwner = { owner: OwnerType.FAMILY, ownerId: 'fam-1' };
const dog = { itemId: 'dog', position: 0, quantity: 0.2, unit: 'kilogram' as const };
const soap = { itemId: 'soap', position: 1, quantity: 1, unit: 'unit' as const };

function input(candidates: { description: string; id: string; unit: string }[]) {
  return {
    describeItems: jest.fn().mockResolvedValue(
      new Map([
        ['dog', 'Dog food'],
        ['milk', 'Milk'],
        ['soap', 'Soap'],
      ]),
    ),
    findCandidates: jest.fn().mockResolvedValue(candidates),
    routineId: 'routine-1',
    targetOwner,
  };
}

describe('RelinkStockItemsUseCase', () => {
  it('SHOULD move a link to the item with the same name key and unit and clear the rest (AC 172)', async () => {
    spies.findTasksByRoutine.mockResolvedValue([
      taskFixture({ id: 't1', name: 'Feed', stockLinks: [dog, soap] }),
    ]);
    const params = input([
      { description: 'dog FOOD', id: 'fam-dog', unit: 'kilogram' },
      { description: 'Soap', id: 'fam-soap', unit: 'liter' },
    ]);

    await expect(setup.execute(params)).resolves.toEqual({
      cleared: [{ itemName: 'Soap', taskId: 't1', taskName: 'Feed' }],
    });
    expect(params.describeItems).toHaveBeenCalledWith(['dog', 'soap']);
    expect(params.findCandidates).toHaveBeenCalledWith(['Dog food', 'Soap'], targetOwner);
    expect(stockSpies.moveLinks).toHaveBeenCalledWith([
      { fromItemId: 'dog', taskId: 't1', toItemId: 'fam-dog', unit: 'kilogram' },
    ]);
    expect(stockSpies.deleteLinks).toHaveBeenCalledWith([{ itemId: 'soap', taskId: 't1' }]);
  });

  it('SHOULD clear every link when the family has no matching item', async () => {
    spies.findTasksByRoutine.mockResolvedValue([taskFixture({ id: 't1', stockLinks: [dog] })]);

    const result = await setup.execute(input([]));

    expect(result.cleared).toHaveLength(1);
    expect(stockSpies.moveLinks).not.toHaveBeenCalled();
    expect(stockSpies.deleteLinks).toHaveBeenCalledTimes(1);
  });

  it('SHOULD include the links of archived tasks', async () => {
    spies.findTasksByRoutine.mockResolvedValue([]);
    spies.findArchivedTasks.mockResolvedValue([{ id: 't9', name: 'Old' }]);
    stockSpies.findTaskLinks.mockResolvedValue([{ ...dog, taskId: 't9' }]);

    const result = await setup.execute(input([]));

    expect(stockSpies.findTaskLinks).toHaveBeenCalledWith(['t9']);
    expect(result.cleared).toEqual([{ itemName: 'Dog food', taskId: 't9', taskName: 'Old' }]);
  });

  it('SHOULD touch nothing when no task has links', async () => {
    spies.findTasksByRoutine.mockResolvedValue([taskFixture()]);

    const params = input([]);

    await expect(setup.execute(params)).resolves.toEqual({ cleared: [] });
    expect(params.describeItems).not.toHaveBeenCalled();
    expect(stockSpies.moveLinks).not.toHaveBeenCalled();
    expect(stockSpies.deleteLinks).not.toHaveBeenCalled();
  });

  it('SHOULD skip the candidate lookup WHEN the items have no name AND label an unknown task with an empty name', async () => {
    spies.findTasksByRoutine.mockResolvedValue([]);
    spies.findArchivedTasks.mockResolvedValue([{ id: 't9', name: 'Old' }]);
    stockSpies.findTaskLinks.mockResolvedValue([{ ...dog, taskId: 'ghost' }]);

    const params = { ...input([]), describeItems: jest.fn().mockResolvedValue(new Map()) };
    const result = await setup.execute(params);

    expect(params.findCandidates).not.toHaveBeenCalled();
    expect(stockSpies.deleteLinks).toHaveBeenCalledWith([{ itemId: 'dog', taskId: 'ghost' }]);
    expect(result.cleared).toHaveLength(1);
  });
});
