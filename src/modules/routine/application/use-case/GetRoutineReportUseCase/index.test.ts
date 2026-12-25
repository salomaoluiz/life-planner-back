import { overrideFixture } from '@routine/domain/entity/mocks/routineSwap.fixture';
import { ReportKind, RoutineMarkStatus } from '@routine/domain/enum';
import { addDays } from '@routine/domain/service/LocalDay';
import {
  dailyFamilyTask,
  personalDaily,
  REPORT_CLOCK,
  reportMark,
} from '@routine/domain/service/ReportOccurrences/fixtures';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { setup, spies, swaps } from './index.mocks';

const base = {
  accessibleOwners: [
    { owner: OwnerType.USER, ownerId: 'user-a' },
    { owner: OwnerType.FAMILY, ownerId: 'family-1' },
  ],
  clock: REPORT_CLOCK,
  kind: ReportKind.WEEK,
  memberIdsByFamily: new Map([['family-1', ['user-a', 'user-b']]]),
  names: new Map([
    ['user-a', 'Alex'],
    ['user-b', 'Bia'],
  ]),
  ownerId: 'ALL',
  timeZone: 'America/Sao_Paulo',
  userId: 'user-a',
};
async function codeOf(promise: Promise<unknown>) {
  return promise.catch((error: { response?: { code?: string } }) => error.response?.code);
}
function done(taskId: string, from: string, to: string, doneById = 'user-a') {
  const marks = [];

  for (let day = from; day <= to; day = addDays(day, 1)) {
    marks.push(reportMark(taskId, day, RoutineMarkStatus.DONE, { doneById }));
  }

  return marks;
}

describe('GetRoutineReportUseCase', () => {
  const task = dailyFamilyTask({ startDate: '2026-12-07' });

  beforeEach(() => {
    spies.findWeekTasks.mockResolvedValue([task]);
    // Previous week: 6 done, Dec 20 missed. Current week: Dec 21-22 done, Dec 23 missed.
    spies.findReportMarks.mockResolvedValue([
      ...done('task-1', '2026-12-14', '2026-12-19'),
      ...done('task-1', '2026-12-21', '2026-12-22'),
    ]);
  });

  it('SHOULD answer the overview with the previous period and the rate delta', async () => {
    const data = await setup.execute(base);

    expect(data.overview).toEqual({
      done: 2,
      missed: 1,
      previous: { done: 6, missed: 1, rate: 86, skipped: 0 },
      rate: 67,
      rateDelta: -19,
      skipped: 0,
    });
    expect(data.hasRoutines).toBe(true);
    expect(data.series).toHaveLength(7);
    expect(data.routines).toMatchObject([{ done: 2, missed: 1, name: 'House', rate: 67 }]);
  });

  it('SHOULD read the tasks, the overrides AND the period marks once, plus the 12 months of the candidates', async () => {
    await setup.execute(base);

    expect(spies.findWeekTasks).toHaveBeenCalledTimes(1);
    expect(swaps.findOverridesBetween).toHaveBeenCalledTimes(1);
    expect(spies.findReportMarks).toHaveBeenCalledTimes(2);
    expect(spies.findReportMarks.mock.calls[0][0]).toMatchObject({
      from: '2026-12-14',
      to: '2026-12-31',
    });
    expect(spies.findReportMarks.mock.calls[1][0]).toEqual({
      floatingTaskIds: [],
      from: '2025-12-24',
      taskIds: ['task-1'],
      to: '2026-12-24',
    });
  });

  it('SHOULD skip the 12 month read WHEN no task has a closed unit', async () => {
    spies.findWeekTasks.mockResolvedValue([dailyFamilyTask({ startDate: '2026-12-28' })]);
    spies.findReportMarks.mockResolvedValue([]);

    const data = await setup.execute(base);

    expect(spies.findReportMarks).toHaveBeenCalledTimes(1);
    expect(data.hasRoutines).toBe(true);
    expect(data.routines).toEqual([]);
  });

  it('SHOULD answer hasRoutines false AND zeros WITHOUT tasks', async () => {
    spies.findWeekTasks.mockResolvedValue([]);
    spies.findReportMarks.mockResolvedValue([]);

    const data = await setup.execute(base);

    expect(data.hasRoutines).toBe(false);
    expect(data.overview).toMatchObject({ done: 0, missed: 0, rate: null, rateDelta: null });
    expect(data.series).toHaveLength(7);
  });

  it('SHOULD refuse a wrong start BEFORE any read, a range overflow too', async () => {
    expect(await codeOf(setup.execute({ ...base, start: '2026-12-22' }))).toBe(
      'PERIOD_START_INVALID',
    );
    expect(
      await codeOf(setup.execute({ ...base, kind: ReportKind.MONTH, start: '2025-11-01' })),
    ).toBe('PERIOD_OUT_OF_RANGE');
    expect(spies.findWeekTasks).not.toHaveBeenCalled();
  });

  it('SHOULD give only the viewer card AND null fields for a personal scope', async () => {
    const personal = personalDaily({ startDate: '2026-12-21' });

    spies.findWeekTasks.mockResolvedValue([personal]);
    spies.findReportMarks.mockResolvedValue(done(personal.id, '2026-12-21', '2026-12-22'));

    const data = await setup.execute({ ...base, ownerId: 'PERSONAL' });

    expect(data.people).toHaveLength(1);
    expect(data.people[0]).toMatchObject({ load: null, name: 'Alex' });
    expect(data.fairShare).toBeNull();
    expect(data.unowned).toBeNull();
  });

  it('SHOULD give one card per distinct user for two families AND list a former member only with stored marks', async () => {
    const second = dailyFamilyTask({
      id: 'task-2',
      routine: { ...task.routine, id: 'routine-2', ownerId: 'family-2' },
      startDate: '2026-12-21',
    });

    spies.findWeekTasks.mockResolvedValue([task, second]);
    spies.findReportMarks.mockResolvedValue([
      ...done('task-1', '2026-12-21', '2026-12-22', 'ghost'),
      ...done('task-2', '2026-12-21', '2026-12-22', 'user-b'),
    ]);

    const data = await setup.execute({
      ...base,
      accessibleOwners: [
        ...base.accessibleOwners,
        { owner: OwnerType.FAMILY, ownerId: 'family-2' },
      ],
      memberIdsByFamily: new Map([
        ['family-1', ['user-a', 'user-b']],
        ['family-2', ['user-b', 'user-a']],
      ]),
    });

    expect(data.people.map((card) => card.userId ?? card.formerKey)).toEqual([
      'user-a',
      'user-b',
      expect.stringMatching(/^fm-/),
    ]);
    expect(data.people[2]).toMatchObject({ kind: 'FORMER_MEMBER', name: null, userId: null });
  });

  it('SHOULD wire the highlights: a streak, the most missed task AND an alert', async () => {
    const streak = dailyFamilyTask({ id: 'task-2', name: 'Dishes', startDate: '2026-12-14' });
    const lost = dailyFamilyTask({ id: 'task-3', name: 'Floor', startDate: '2026-12-18' });

    spies.findWeekTasks.mockResolvedValue([streak, lost]);
    spies.findReportMarks.mockResolvedValue(done('task-2', '2026-12-14', '2026-12-23'));

    const { highlights } = await setup.execute(base);

    expect(highlights.streaks).toMatchObject([{ length: 10, name: 'Dishes', unit: 'OCCURRENCE' }]);
    expect(highlights.mostMissed).toMatchObject([{ name: 'Floor' }]);
    expect(highlights.alerts).toMatchObject([{ endedOn: null, name: 'Floor', userId: 'user-a' }]);
  });

  it('SHOULD read the overrides of a family task AND keep going WHEN the family has no member list or the people have no name', async () => {
    swaps.findOverridesBetween.mockResolvedValue([
      overrideFixture({ dueDate: '2026-12-22', taskId: 'task-1', userId: 'user-b' }),
    ]);

    const data = await setup.execute({
      ...base,
      memberIdsByFamily: new Map(),
      names: new Map(),
    });

    expect(swaps.findOverridesBetween).toHaveBeenCalledTimes(1);
    expect(data.hasRoutines).toBe(true);
    expect(data.people.every((card) => card.name === null)).toBe(true);
  });
});
