import { routineFixture, taskFixture } from '@routine/domain/entity/mocks/routine.fixture';
import { RoutineFrequencyKind, RoutineStockMode, RoutineTimeKind } from '@routine/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { countMarks, setup, spies, summary } from './index.mocks';

const accessibleOwners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-1' },
];

const context = { clock: { minutes: 600, today: '2026-12-24' }, timeZone: 'America/Sao_Paulo' };

describe('GetRoutineByIdUseCase', () => {
  it('SHOULD return the routine with its tasks by name AND the archived ones', async () => {
    spies.findRoutineById.mockResolvedValue(routineFixture());
    spies.findTasksByRoutine.mockResolvedValue([
      taskFixture({ id: 't-3', name: 'Zebra' }),
      taskFixture({ id: 't-1', name: 'água' }),
      taskFixture({ assigneeIds: ['u2'], id: 't-2', name: 'Bath' }),
      taskFixture({ assigneeIds: ['u1', 'u2'], id: 't-4', name: 'Dishes' }),
    ]);
    spies.findArchivedTasks.mockResolvedValue([
      {
        archivedAt: new Date('2026-12-01T00:00:00.000Z'),
        endDate: null,
        frequency: { kind: RoutineFrequencyKind.ONCE },
        id: 't-9',
        name: 'Old',
        scheduleChangedOn: null,
        startDate: '2026-11-01',
        time: { kind: RoutineTimeKind.ANY },
      },
    ]);

    const detail = await setup.execute({ ...context, accessibleOwners, id: 'routine-1' });

    expect(detail.tasks.map((task) => task.id)).toEqual(['t-1', 't-2', 't-4', 't-3']);
    expect(detail.item).toMatchObject({ taskCount: 4, taskPreview: ['água', 'Bath', 'Dishes'] });
    expect(detail.archivedTasks).toHaveLength(1);
    expect(spies.findTasksByRoutine).toHaveBeenCalledWith('routine-1', 100);
    expect(spies.findArchivedTasks).toHaveBeenCalledWith('routine-1', 50);
  });

  it('SHOULD show the assignee union only on a family routine AND read only on an archived family', async () => {
    spies.findRoutineById.mockResolvedValue(
      routineFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-1' }),
    );
    spies.findTasksByRoutine.mockResolvedValue([
      taskFixture({ assigneeIds: ['u2'], id: 't-1' }),
      taskFixture({ assigneeIds: ['u1', 'u2'], id: 't-2', name: 'Other' }),
    ]);

    const detail = await setup.execute({ ...context, accessibleOwners, id: 'routine-1' });

    expect(detail.item).toMatchObject({ assigneeIds: ['u1', 'u2'], readOnly: true });
  });

  it('SHOULD return the mark count of the routine AND of each task (0 when none)', async () => {
    spies.findRoutineById.mockResolvedValue(routineFixture());
    spies.findTasksByRoutine.mockResolvedValue([
      taskFixture({ id: 't-1', name: 'A' }),
      taskFixture({ id: 't-2', name: 'B' }),
    ]);
    countMarks.execute.mockResolvedValue({ routine: 4, tasks: new Map([['t-1', 4]]) });

    const detail = await setup.execute({ ...context, accessibleOwners, id: 'routine-1' });

    expect(countMarks.execute).toHaveBeenCalledWith({ routineId: 'routine-1' });
    expect(detail.item.markCount).toBe(4);
    expect(detail.tasks.map((task) => task.markCount)).toEqual([4, 0]);
  });

  it('SHOULD answer 404 for a missing or unreadable routine', async () => {
    spies.findRoutineById.mockResolvedValue(null);
    await expect(setup.execute({ ...context, accessibleOwners, id: 'x' })).rejects.toMatchObject({
      status: 404,
    });

    spies.findRoutineById.mockResolvedValue(routineFixture({ ownerId: 'other' }));
    await expect(setup.execute({ ...context, accessibleOwners, id: 'x' })).rejects.toMatchObject({
      status: 404,
    });
  });

  it('SHOULD add the history summary to each task AND archived task, read once (spec 182)', async () => {
    spies.findRoutineById.mockResolvedValue(routineFixture());
    spies.findTasksByRoutine.mockResolvedValue([
      taskFixture({ id: 't-1', name: 'A' }),
      taskFixture({ id: 't-2', name: 'B' }),
    ]);
    spies.findArchivedTasks.mockResolvedValue([
      {
        archivedAt: new Date('2026-12-01T00:00:00.000Z'),
        endDate: null,
        frequency: { kind: RoutineFrequencyKind.ONCE },
        id: 't-9',
        name: 'Old',
        scheduleChangedOn: null,
        startDate: '2026-11-01',
        time: { kind: RoutineTimeKind.ANY },
      },
    ]);
    summary.execute.mockResolvedValue(
      new Map([
        ['t-1', { rate30: 80, streak: 4, streakCapped: false }],
        ['t-9', { rate30: null, streak: 0, streakCapped: false }],
      ]),
    );

    const detail = await setup.execute({ ...context, accessibleOwners, id: 'routine-1' });

    expect(summary.execute).toHaveBeenCalledTimes(1);
    expect(summary.execute).toHaveBeenCalledWith(
      expect.objectContaining({ clock: context.clock, timeZone: context.timeZone }),
    );
    expect(detail.tasks.map((task) => task.history)).toEqual([
      { rate30: 80, streak: 4, streakCapped: false },
      null,
    ]);
    expect(detail.archivedTasks[0].history).toEqual({
      rate30: null,
      streak: 0,
      streakCapped: false,
    });
  });

  it('SHOULD carry the stock mode and the links of each task (spec 186)', async () => {
    const link = { itemId: 'i1', position: 0, quantity: 0.2, unit: 'kilogram' as const };

    spies.findRoutineById.mockResolvedValue(routineFixture());
    spies.findTasksByRoutine.mockResolvedValue([
      taskFixture({ id: 't-1', stockLinks: [link], stockMode: RoutineStockMode.ASK }),
    ]);
    spies.findArchivedTasks.mockResolvedValue([]);
    countMarks.execute.mockResolvedValue({ routine: 0, tasks: new Map() });
    summary.execute.mockResolvedValue(new Map());

    const detail = await setup.execute({ accessibleOwners, id: 'routine-1', ...context });

    expect(detail.tasks[0]).toMatchObject({ stockLinks: [link], stockMode: 'ASK' });
  });
});
