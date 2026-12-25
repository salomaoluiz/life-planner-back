import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { setup, stockSpies } from './index.mocks';

const accessibleOwners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];
function link(overrides: Record<string, unknown> = {}) {
  return {
    frequency: { kind: 'ONCE' },
    itemId: 'i1',
    ownerId: 'user-1',
    ownerType: OwnerType.USER,
    quantity: 0.2,
    routineArchived: false,
    routineColor: '#3F4AC0',
    routineId: 'r1',
    routineName: 'Pets',
    taskArchived: false,
    taskId: 't1',
    taskName: 'Feed',
    unit: 'kilogram',
    ...overrides,
  };
}

describe('GetRoutineStockLabelsUseCase', () => {
  it('SHOULD do ONE read for a call with only mark ids', async () => {
    stockSpies.findMarkLabels.mockResolvedValue([
      {
        doneById: 'u1',
        dueDate: '2026-12-24',
        markId: 'm1',
        routineId: 'r1',
        taskId: 't1',
        taskName: 'Feed',
      },
    ]);

    const labels = await setup.execute({ accessibleOwners, markIds: ['m1', 'm-gone'] });

    expect(labels.marks.get('m1')).toMatchObject({ doneById: 'u1', taskName: 'Feed' });
    expect(labels.marks.has('m-gone')).toBe(false);
    expect(labels.links.size).toBe(0);
    expect(stockSpies.findMarkLabels).toHaveBeenCalledTimes(1);
    expect(stockSpies.findLinksByItems).not.toHaveBeenCalled();
  });

  it('SHOULD group the links by item and hide archived tasks, archived routines and unreadable owners', async () => {
    stockSpies.findLinksByItems.mockResolvedValue([
      link(),
      link({ taskId: 't2', taskName: 'Bowl' }),
      link({ taskArchived: true, taskId: 't3' }),
      link({ routineArchived: true, taskId: 't4' }),
      link({ ownerId: 'someone', taskId: 't5' }),
      link({ itemId: 'i2', taskId: 't6' }),
    ]);

    const labels = await setup.execute({ accessibleOwners, itemIds: ['i1', 'i2'] });

    expect(labels.links.get('i1')?.map((entry) => entry.taskId)).toEqual(['t1', 't2']);
    expect(labels.links.get('i2')?.map((entry) => entry.taskId)).toEqual(['t6']);
    expect(labels.links.get('i1')?.[0]).toEqual({
      frequency: { kind: 'ONCE' },
      ownerId: 'user-1',
      ownerType: 'USER',
      quantity: 0.2,
      routineColor: '#3F4AC0',
      routineId: 'r1',
      routineName: 'Pets',
      taskId: 't1',
      taskName: 'Feed',
      unit: 'kilogram',
    });
    expect(stockSpies.findLinksByItems).toHaveBeenCalledTimes(1);
    expect(stockSpies.findMarkLabels).not.toHaveBeenCalled();
  });

  it('SHOULD read nothing without ids', async () => {
    const labels = await setup.execute({ accessibleOwners });

    expect(labels.marks.size + labels.links.size).toBe(0);
    expect(stockSpies.findLinksByItems).not.toHaveBeenCalled();
    expect(stockSpies.findMarkLabels).not.toHaveBeenCalled();
  });
});
