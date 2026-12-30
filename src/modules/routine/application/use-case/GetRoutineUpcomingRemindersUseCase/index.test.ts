import { NotFoundException } from '@nestjs/common';

import { routineFixture } from '@routine/domain/entity/mocks/routine.fixture';
import { overrideFixture } from '@routine/domain/entity/mocks/routineSwap.fixture';
import { markFixture } from '@routine/domain/entity/mocks/routineTaskMark.fixture';
import { RoutineFrequencyKind, RoutineTimeKind } from '@routine/domain/enum';
import { timedTask } from '@routine/domain/service/RoutineNoticeRecipients/fixtures';
import { utcToInstant } from '@routine/domain/service/RoutineReminderPlan/fixtures';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { notices, routines, setup, spies, swaps } from './index.mocks';

// Thursday 2026-12-24, 12:00 UTC (the zone of the test is UTC).
const now = new Date('2026-12-24T12:00:00.000Z');
const family = routineFixture({ id: 'routine-1', owner: OwnerType.FAMILY, ownerId: 'family-1' });
const base = {
  accessibleOwners: [{ owner: OwnerType.FAMILY, ownerId: 'family-1' }],
  disabledFamilyIds: [] as string[],
  now,
  quiet: { endMinute: 420, startMinute: 1320 },
  reminderEnabled: true,
  routineId: 'routine-1',
  timeZone: 'UTC',
  toInstant: utcToInstant,
  userId: 'ana',
};
function at(time: string, overrides = {}, personal = false) {
  return timedTask({ time: { kind: RoutineTimeKind.EXACT, time }, ...overrides }, personal);
}

describe('GetRoutineUpcomingRemindersUseCase', () => {
  beforeEach(() => {
    routines.findRoutineById.mockResolvedValue(family);
  });

  it('SHOULD skip the rows of today that already passed and list tomorrow on', async () => {
    spies.findTimedTasks.mockResolvedValue([at('10:00'), at('19:00', { id: 'later' })]);

    const { muted, upcoming } = await setup.execute(base);

    expect(muted).toBe(false);
    expect(upcoming.slice(0, 3).map((row) => `${row.dueDate} ${row.time}`)).toEqual([
      '2026-12-24 19:00',
      '2026-12-25 10:00',
      '2026-12-25 19:00',
    ]);
    expect(upcoming[0]).toMatchObject({ skipped: null, takenById: null, whose: 'ANY_MEMBER' });
  });

  it('SHOULD cap the list at 20 rows over 7 days', async () => {
    spies.findTimedTasks.mockResolvedValue([
      at('13:00'),
      at('14:00', { id: 't2' }),
      at('15:00', { id: 't3' }),
    ]);

    const { upcoming } = await setup.execute(base);

    expect(upcoming).toHaveLength(20);
    expect(spies.findTimedTasks).toHaveBeenCalledWith({
      from: '2026-12-24',
      routineId: 'routine-1',
      to: '2026-12-30',
    });
  });

  it('SHOULD leave out marked occurrences', async () => {
    spies.findTimedTasks.mockResolvedValue([at('19:00')]);
    spies.findMarks.mockResolvedValue([markFixture({ dueDate: '2026-12-25', taskId: 'task-1' })]);

    const { upcoming } = await setup.execute({ ...base, accessibleOwners: base.accessibleOwners });

    expect(upcoming.map((row) => row.dueDate)).not.toContain('2026-12-25');
  });

  it('SHOULD flag a quiet-hours row (06:30 inside 22:00-07:00)', async () => {
    spies.findTimedTasks.mockResolvedValue([at('06:30')]);

    const { upcoming } = await setup.execute(base);

    expect(upcoming[0]).toMatchObject({
      dueDate: '2026-12-25',
      skipped: 'QUIET_HOURS',
      time: '06:30',
    });
  });

  it('SHOULD flag a swapped-away row with the taker, before the quiet hours flag', async () => {
    spies.findTimedTasks.mockResolvedValue([at('06:30', { assigneeIds: ['ana'] })]);
    swaps.findOverridesBetween.mockResolvedValue([
      overrideFixture({ dueDate: '2026-12-25', taskId: 'task-1', userId: 'bia' }),
    ]);

    const { upcoming } = await setup.execute(base);

    expect(upcoming[0]).toMatchObject({
      dueDate: '2026-12-25',
      skipped: 'SWAPPED_AWAY',
      takenById: 'bia',
      whose: 'MINE',
    });
  });

  it('SHOULD give the rows of a task of someone else to nobody but its owner', async () => {
    spies.findTimedTasks.mockResolvedValue([at('19:00', { assigneeIds: ['bia'] })]);

    await expect(setup.execute(base)).resolves.toMatchObject({ upcoming: [] });
  });

  it('SHOULD name SEVERAL and PERSONAL', async () => {
    spies.findTimedTasks.mockResolvedValue([at('19:00', { assigneeIds: ['ana', 'bia'] })]);
    const several = await setup.execute(base);

    expect(several.upcoming[0].whose).toBe('SEVERAL');

    routines.findRoutineById.mockResolvedValue(routineFixture({ id: 'routine-1', ownerId: 'ana' }));
    spies.findTimedTasks.mockResolvedValue([at('19:00', {}, true)]);
    const personal = await setup.execute({
      ...base,
      accessibleOwners: [{ owner: OwnerType.USER, ownerId: 'ana' }],
    });

    expect(personal.upcoming[0]).toMatchObject({ whose: 'PERSONAL' });
  });

  it('SHOULD be empty when muted, when the type is off, when the family switch is off or when the family is archived', async () => {
    spies.findTimedTasks.mockResolvedValue([at('19:00')]);
    notices.isMuted.mockResolvedValueOnce(true);
    await expect(setup.execute(base)).resolves.toMatchObject({ muted: true, upcoming: [] });

    await expect(setup.execute({ ...base, reminderEnabled: false })).resolves.toMatchObject({
      muted: false,
      upcoming: [],
    });
    await expect(
      setup.execute({ ...base, disabledFamilyIds: ['family-1'] }),
    ).resolves.toMatchObject({
      upcoming: [],
    });
    await expect(
      setup.execute({
        ...base,
        accessibleOwners: [{ archived: true, owner: OwnerType.FAMILY, ownerId: 'family-1' }],
      }),
    ).resolves.toMatchObject({ upcoming: [] });
    expect(spies.findTimedTasks).not.toHaveBeenCalled();
  });

  it('SHOULD answer 404 for a routine the caller cannot read', async () => {
    routines.findRoutineById.mockResolvedValue(null);

    await expect(setup.execute(base)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('SHOULD return an empty list without timed tasks', async () => {
    spies.findTimedTasks.mockResolvedValue([]);

    await expect(setup.execute(base)).resolves.toMatchObject({ upcoming: [] });
    expect(spies.findMarks).not.toHaveBeenCalled();
  });

  it('SHOULD list a ONCE task with an override and order tasks of the same time by name', async () => {
    spies.findTimedTasks.mockResolvedValue([
      at('19:00', { id: 'b', name: 'Bravo' }),
      at('19:00', { id: 'a', name: 'Alpha' }),
      at('20:00', {
        frequency: { kind: RoutineFrequencyKind.ONCE },
        id: 'once',
        startDate: '2026-12-25',
      }),
    ]);
    swaps.findOverridesBetween.mockResolvedValue([
      overrideFixture({ dueDate: '2026-12-25', taskId: 'once', userId: 'ana' }),
    ]);

    const { upcoming } = await setup.execute(base);

    expect(spies.findMarks).toHaveBeenCalledWith(
      expect.objectContaining({ onceTaskIds: ['once'] }),
    );
    expect(upcoming.slice(0, 2).map((row) => row.taskName)).toEqual(['Alpha', 'Bravo']);
  });
});
