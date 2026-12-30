import { overrideFixture } from '@routine/domain/entity/mocks/routineSwap.fixture';
import { markFixture } from '@routine/domain/entity/mocks/routineTaskMark.fixture';
import { RoutineFrequencyKind, RoutineTimeKind } from '@routine/domain/enum';
import { timedTask } from '@routine/domain/service/RoutineNoticeRecipients/fixtures';
import { utcToInstant } from '@routine/domain/service/RoutineReminderPlan/fixtures';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { notices, setup, spies, swaps } from './index.mocks';

// Thursday 2026-12-24, 12:00 UTC; the zone of the test is UTC. Quiet 22:00-07:00, summary at 08:00.
const base = {
  accessibleOwners: [
    { owner: OwnerType.USER, ownerId: 'ana' },
    { owner: OwnerType.FAMILY, ownerId: 'family-1' },
  ],
  now: new Date('2026-12-24T12:00:00.000Z'),
  quiet: { endMinute: 420, startMinute: 1320 },
  summaryMinute: 480,
  timeZone: 'UTC',
  toInstant: utcToInstant,
  userId: 'ana',
};
function at(time: string, id: string, overrides = {}, personal = false) {
  return timedTask(
    { id, name: id, time: { kind: RoutineTimeKind.EXACT, time }, ...overrides },
    personal,
  );
}

describe('GetRoutineNoticesTodayUseCase', () => {
  it('SHOULD group the tasks of one minute, add the late row one hour later and sort by minute then kind', async () => {
    spies.findDayTasks.mockResolvedValue([at('19:00', 'b'), at('19:00', 'a'), at('20:30', 'c')]);

    const items = await setup.execute(base);

    expect(items.map((item) => `${item.minute} ${item.kind} ${item.count}`)).toEqual([
      '480 SUMMARY 1',
      `${19 * 60} REMINDER 2`,
      `${20 * 60} LATE 2`,
      `${20 * 60 + 30} REMINDER 1`,
      `${21 * 60 + 30} LATE 1`,
    ]);
    expect(items[1]).toMatchObject({ names: ['a', 'b'], type: 'ROUTINE_REMINDER' });
    expect(items[2]).toMatchObject({ type: 'ROUTINE_ALERT' });
  });

  it('SHOULD drop a quiet reminder and keep its late row outside the quiet window, and the reverse', async () => {
    // 06:30 is quiet, its 07:30 late row is not; 21:30 is not quiet, its 22:30 late row is.
    spies.findDayTasks.mockResolvedValue([at('06:30', 'early'), at('21:30', 'night')]);

    const rows = (await setup.execute(base)).filter((item) => item.kind !== 'SUMMARY');

    expect(rows.map((item) => `${item.minute} ${item.kind}`)).toEqual([
      `${7 * 60 + 30} LATE`,
      `${21 * 60 + 30} REMINDER`,
    ]);
  });

  it('SHOULD include the rows that already passed, build the summary and leave out muted routines', async () => {
    spies.findDayTasks.mockResolvedValue([at('08:00', 'past'), at('09:00', 'muted-task')]);
    notices.findMutes.mockResolvedValue(new Set());

    const [reminder, summary] = await setup.execute(base);

    expect(summary).toMatchObject({ kind: 'SUMMARY', summary: { overdue: 0, timed: 2, today: 2 } });
    expect(reminder).toMatchObject({ kind: 'REMINDER', minute: 480 });

    notices.findMutes.mockResolvedValue(new Set(['routine-1|ana']));
    await expect(setup.execute(base)).resolves.toEqual([]);
  });

  it('SHOULD skip marked occurrences and the tasks of someone else', async () => {
    spies.findDayTasks.mockResolvedValue([
      at('19:00', 'done'),
      at('19:15', 'bia-task', { assigneeIds: ['bia'] }),
    ]);
    spies.findMarks.mockResolvedValue([markFixture({ dueDate: '2026-12-24', taskId: 'done' })]);

    await expect(setup.execute(base)).resolves.toEqual([]);
  });

  it('SHOULD read each repository once and nothing more without tasks', async () => {
    spies.findDayTasks.mockResolvedValue([at('19:00', 'a')]);
    await setup.execute(base);

    expect(spies.findDayTasks).toHaveBeenCalledTimes(1);
    expect(spies.findMarks).toHaveBeenCalledTimes(1);
    expect(swaps.findOverridesBetween).toHaveBeenCalledTimes(1);
    expect(notices.findMutes).toHaveBeenCalledTimes(1);

    spies.findDayTasks.mockResolvedValue([]);
    spies.findMarks.mockClear();
    await expect(setup.execute(base)).resolves.toEqual([]);
    expect(spies.findMarks).not.toHaveBeenCalled();
  });

  it('SHOULD read the overrides only for family tasks and list a ONCE task of the day', async () => {
    spies.findDayTasks.mockResolvedValue([
      at('19:00', 'personal', {}, true),
      at('20:00', 'once', {
        frequency: { kind: RoutineFrequencyKind.ONCE },
        startDate: '2026-12-24',
      }),
    ]);
    swaps.findOverridesBetween.mockResolvedValue([
      overrideFixture({ dueDate: '2026-12-24', taskId: 'once', userId: 'ana' }),
    ]);

    const items = await setup.execute(base);

    expect(swaps.findOverridesBetween).toHaveBeenCalledWith(['once'], '2026-12-24', '2026-12-24');
    expect(spies.findMarks).toHaveBeenCalledWith(
      expect.objectContaining({ onceTaskIds: ['once'] }),
    );
    expect(items.some((item) => item.kind === 'REMINDER')).toBe(true);

    spies.findDayTasks.mockResolvedValue([at('19:00', 'personal', {}, true)]);
    swaps.findOverridesBetween.mockClear();
    await setup.execute(base);
    expect(swaps.findOverridesBetween).not.toHaveBeenCalled();
  });
});
