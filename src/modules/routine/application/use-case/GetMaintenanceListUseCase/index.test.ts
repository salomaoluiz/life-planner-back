import { dayTaskFixture, markFixture } from '@routine/domain/entity/mocks/routineTaskMark.fixture';
import { RecurrenceUnit, RoutineFrequencyKind, RoutineScheduleMode } from '@routine/domain/enum';
import { TaskFrequency } from '@routine/domain/value-object/TaskFrequency';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { setup, spies } from './index.mocks';

const accessibleOwners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-old' },
];
const clock = { minutes: 600, today: '2026-12-24' };
const loadUserNames = jest.fn();
const base = { accessibleOwners, clock, loadUserNames, userId: 'user-1' };
function months(interval: number): TaskFrequency {
  return { interval, kind: RoutineFrequencyKind.INTERVAL, unit: RecurrenceUnit.MONTH };
}
const room = { color: '#C2410C', icon: 'home', id: 'room-1', name: 'Kitchen', position: 0 };
const filter = dayTaskFixture({
  frequency: months(3),
  id: 'filter',
  lastDoneBefore: '2026-08-12',
  name: 'Replace the filter',
  room,
  roomId: 'room-1',
  scheduleMode: RoutineScheduleMode.FROM_LAST_DONE,
  startDate: '2026-08-12',
});

function marks(overrides = {}) {
  return { lastDone: new Map(), latest: new Map(), window: [], ...overrides };
}

beforeEach(() => {
  loadUserNames.mockReset().mockResolvedValue(new Map([['user-2', 'Ana']]));
});

describe('GetMaintenanceListUseCase', () => {
  it('SHOULD list a floating task 42 days overdue with the last time done it echoes (AC 197)', async () => {
    spies.findDayTasks.mockResolvedValue([filter]);
    spies.findMaintenanceMarks.mockResolvedValue(marks());

    const result = await setup.execute(base);

    expect(result.counts).toEqual({ later: 0, overdue: 1, soon: 0 });
    expect(result.sections.overdue[0]).toMatchObject({
      lastDone: null,
      lastDoneBefore: '2026-08-12',
      next: { daysOverdue: 42, dueDate: '2026-11-12', state: 'OVERDUE' },
      roomId: 'room-1',
      taskId: 'filter',
    });
    expect(result.rooms).toEqual([room]);
    expect(result.routines).toEqual([
      { color: '#4F5BD5', icon: 'clock-outline', id: 'routine-1', name: 'House' },
    ]);
  });

  it('SHOULD move it to later after a DONE mark today AND resolve the name with ONE call', async () => {
    const done = markFixture({
      doneById: 'user-2',
      doneOn: '2026-12-24',
      dueDate: '2026-11-12',
      note: 'ok',
      taskId: 'filter',
    });

    spies.findDayTasks.mockResolvedValue([filter, filter]);
    spies.findMaintenanceMarks.mockResolvedValue(
      marks({
        lastDone: new Map([['filter', done]]),
        latest: new Map([['filter', { ...done, closedSinceRotation: 0 }]]),
      }),
    );

    const result = await setup.execute(base);

    expect(result.sections.later[0]).toMatchObject({
      lastDone: { daysAgo: 0, doneByName: 'Ana', doneOn: '2026-12-24', note: 'ok' },
      lastDoneBefore: null,
      next: { dueDate: '2027-03-24', state: 'PENDING' },
    });
    expect(loadUserNames).toHaveBeenCalledTimes(1);
    expect(loadUserNames).toHaveBeenCalledWith(['user-2']);
    expect(JSON.stringify(result)).not.toMatch(/email/i);
  });

  it('SHOULD skip the names call when nothing was done', async () => {
    spies.findDayTasks.mockResolvedValue([filter]);
    spies.findMaintenanceMarks.mockResolvedValue(marks());

    await setup.execute(base);

    expect(loadUserNames).not.toHaveBeenCalled();
  });

  it('SHOULD list a monthly calendar task by default AND not with maintenance false, ONCE or a weekly one (AC 207)', async () => {
    const monthly = dayTaskFixture({ frequency: months(1), id: 'm', startDate: '2026-12-18' });

    spies.findDayTasks.mockResolvedValue([
      monthly,
      dayTaskFixture({
        frequency: months(1),
        id: 'off',
        maintenance: false,
        startDate: '2026-12-18',
      }),
      dayTaskFixture({ frequency: { kind: RoutineFrequencyKind.ONCE }, id: 'once' }),
      dayTaskFixture({ id: 'weekly' }),
    ]);
    spies.findMaintenanceMarks.mockResolvedValue(marks());

    const result = await setup.execute(base);

    expect(spies.findMaintenanceMarks).toHaveBeenCalledWith(
      expect.objectContaining({ from: '2026-10-18', taskIds: ['m'] }),
    );
    expect(result.sections.overdue.map((item) => item.taskId)).toEqual(['m']);
    expect(result.sections.overdue[0].next).toMatchObject({
      daysOverdue: 6,
      dueDate: '2026-12-18',
      state: 'OVERDUE',
    });
  });

  it('SHOULD put a task due today in soon with 0 days AND split soon and later at 30 days', async () => {
    function inDays(id: string, startDate: string) {
      return dayTaskFixture({ frequency: months(12), id, name: id, startDate });
    }

    spies.findDayTasks.mockResolvedValue([
      inDays('today', '2026-12-24'),
      inDays('d30', '2027-01-23'),
      inDays('d31', '2027-01-24'),
    ]);
    spies.findMaintenanceMarks.mockResolvedValue(marks());

    const result = await setup.execute(base);

    expect(result.sections.soon.map((item) => [item.taskId, item.next?.daysUntil])).toEqual([
      ['today', 0],
      ['d30', 30],
    ]);
    expect(result.sections.later.map((item) => item.taskId)).toEqual(['d31']);
  });

  it('SHOULD sort overdue by days late desc AND the rest by date then name', async () => {
    function late(id: string, from: string) {
      return dayTaskFixture({
        frequency: months(3),
        id,
        lastDoneBefore: from,
        name: id,
        scheduleMode: RoutineScheduleMode.FROM_LAST_DONE,
        startDate: from,
      });
    }

    spies.findDayTasks.mockResolvedValue([
      late('b', '2026-06-01'),
      late('a', '2026-05-01'),
      late('c', '2026-06-01'),
    ]);
    spies.findMaintenanceMarks.mockResolvedValue(marks());

    const result = await setup.execute(base);

    expect(result.sections.overdue.map((item) => item.taskId)).toEqual(['a', 'b', 'c']);
  });

  it('SHOULD filter by a room AND by NONE', async () => {
    const none = dayTaskFixture({ frequency: months(6), id: 'none', startDate: '2027-02-01' });

    spies.findDayTasks.mockResolvedValue([filter, none]);
    spies.findMaintenanceMarks.mockResolvedValue(marks());

    const byRoom = await setup.execute({ ...base, roomId: 'room-1' });
    const byNone = await setup.execute({ ...base, roomId: 'NONE' });

    expect(byRoom.sections.overdue.map((item) => item.taskId)).toEqual(['filter']);
    expect(byRoom.counts.later).toBe(0);
    expect(byNone.sections.later.map((item) => item.taskId)).toEqual(['none']);
  });

  it('SHOULD mark an archived family read only AND refuse an unreadable owner with 403', async () => {
    const archived = dayTaskFixture({
      frequency: months(6),
      id: 'old',
      routine: { ...filter.routine, ownerId: 'fam-old', ownerType: OwnerType.FAMILY },
      startDate: '2027-02-01',
    });

    spies.findDayTasks.mockResolvedValue([archived]);
    spies.findMaintenanceMarks.mockResolvedValue(marks());

    const result = await setup.execute(base);

    expect(result.sections.later[0].readOnly).toBe(true);
    expect(result.owners).toEqual([
      { id: 'user-1', readOnly: false, type: 'USER' },
      { id: 'fam-old', readOnly: true, type: 'FAMILY' },
    ]);
    await expect(setup.execute({ ...base, ownerId: 'other' })).rejects.toMatchObject({
      status: 403,
    });
  });

  it('SHOULD answer a null name WHEN nobody is recorded or the name is unknown AND order rooms by position then id', async () => {
    const other = { ...room, id: 'room-0', name: 'Garage' };
    const unknown = dayTaskFixture({ ...filter, id: 'unknown', room: other, roomId: 'room-0' });
    const nobody = dayTaskFixture({ ...filter, id: 'nobody' });
    function mark(taskId: string, doneById: null | string) {
      return markFixture({ doneById, doneOn: '2026-12-20', dueDate: '2026-11-12', taskId });
    }

    spies.findDayTasks.mockResolvedValue([filter, unknown, nobody]);
    spies.findMaintenanceMarks.mockResolvedValue(
      marks({
        lastDone: new Map([
          ['nobody', mark('nobody', null)],
          ['unknown', mark('unknown', 'user-9')],
        ]),
        latest: new Map(),
      }),
    );

    const result = await setup.execute(base);
    const names = Object.fromEntries(
      [...result.sections.overdue, ...result.sections.soon, ...result.sections.later].map(
        (item) => [item.taskId, item.lastDone?.doneByName],
      ),
    );

    expect(names.unknown).toBeNull();
    expect(names.nobody).toBeNull();
    expect(result.rooms.map((entry) => entry.id)).toEqual(['room-0', 'room-1']);
  });
});
