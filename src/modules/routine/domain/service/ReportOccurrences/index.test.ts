import { RoutineFrequencyKind, RoutineMarkStatus } from '@routine/domain/enum';
import { LocalClock } from '@routine/domain/service/LocalDay';
import { historyWindow } from '@routine/domain/service/TaskHistoryWindow';
import { countedOutcomes } from '@routine/domain/service/TaskOccurrenceOutcomes';

import {
  dailyFamilyTask,
  overridesOf,
  personalDaily,
  REPORT_CLOCK,
  REPORT_TODAY,
  REPORT_ZONE,
  reportMark,
  rotatingTask,
  weeklyTask,
} from './fixtures';
import { buildReportUnits } from './index';

type Input = Parameters<typeof buildReportUnits>[0];

function line(unit: { date: string; outcome: string; ownerUserId: null | string }): string {
  return `${unit.date}:${unit.outcome}:${unit.ownerUserId}`;
}
function run(input: Partial<Input> & Pick<Input, 'tasks'>) {
  return buildReportUnits({
    clock: REPORT_CLOCK,
    from: '2026-12-14',
    marks: [],
    overrides: new Map(),
    timeZone: REPORT_ZONE,
    until: REPORT_TODAY,
    ...input,
  });
}

describe('buildReportUnits owners', () => {
  it('SHOULD let the stored turn of a mark win over the override, the rotation AND the assignee', () => {
    const task = rotatingTask({ startDate: '2026-12-21' });
    const marks = [
      reportMark('task-1', '2026-12-21', RoutineMarkStatus.DONE, {
        doneById: 'user-b',
        turnUserId: 'user-b',
      }),
      reportMark('task-1', '2026-12-22', RoutineMarkStatus.DONE, {
        doneById: 'user-a',
        turnUserId: null,
      }),
    ];
    const overrides = overridesOf([{ dueDate: '2026-12-22', taskId: 'task-1', userId: 'user-b' }]);
    const { units } = run({ from: '2026-12-21', marks, overrides, tasks: [task] });

    expect(units.map(line).slice(0, 2)).toEqual([
      '2026-12-21:DONE:user-b',
      '2026-12-22:DONE:user-b',
    ]);
  });

  it('SHOULD fall back to the rotation turn WHEN there is no override AND no stored turn', () => {
    const task = rotatingTask({ startDate: '2026-12-21' });
    const { units } = run({ from: '2026-12-21', tasks: [task] });

    expect(units.map(line).slice(0, 2)).toEqual([
      '2026-12-21:MISSED:user-a',
      '2026-12-22:MISSED:user-b',
    ]);
  });

  it('SHOULD use the routine owner for a personal routine AND null for several assignees', () => {
    const personal = run({
      from: '2026-12-21',
      tasks: [personalDaily({ startDate: '2026-12-21' })],
    });
    const several = run({
      from: '2026-12-21',
      tasks: [dailyFamilyTask({ assigneeIds: ['user-a', 'user-b'], startDate: '2026-12-21' })],
    });

    expect(personal.units[0].ownerUserId).toBe('user-a');
    expect(personal.entries[0]?.weight ?? null).toBeNull();
    expect(several.units[0].ownerUserId).toBeNull();
    expect(several.unownedTasks).toBe(true);
  });
});

describe('buildReportUnits states', () => {
  it('SHOULD mark an old unmarked date MISSED AND leave a date due today out', () => {
    const task = dailyFamilyTask({ startDate: '2026-12-22' });
    const { units } = run({ from: '2026-12-22', tasks: [task] });

    expect(units.map((unit) => unit.date)).toEqual(['2026-12-22', '2026-12-23']);
    expect(units.map((unit) => unit.outcome)).toEqual(['MISSED', 'MISSED']);
  });

  it('SHOULD count a mark done ahead on its due date', () => {
    const task = dailyFamilyTask({ startDate: '2026-12-22' });
    const marks = [
      reportMark('task-1', '2026-12-28', RoutineMarkStatus.DONE, { doneOn: '2026-12-24' }),
    ];
    const { units } = run({ from: '2026-12-22', marks, tasks: [task] });
    const ahead = units.find((unit) => unit.date === '2026-12-28');

    expect(ahead).toMatchObject({ ahead: true, daysEarly: 4, outcome: 'DONE' });
  });

  it('SHOULD start at the schedule change day AND ignore the marks before it', () => {
    const task = dailyFamilyTask({ scheduleChangedOn: '2026-12-21', startDate: '2026-09-01' });
    const marks = [reportMark('task-1', '2026-12-19')];
    const { entries, units } = run({ from: '2026-12-14', marks, tasks: [task] });

    expect(units[0].date).toBe('2026-12-21');
    expect(entries).toEqual([]);
  });

  it('SHOULD freeze an archived task on its archive day', () => {
    const task = dailyFamilyTask({
      archivedAt: new Date('2026-12-22T15:00:00.000Z'),
      startDate: '2026-12-18',
    });
    const { units } = run({ from: '2026-12-18', tasks: [task] });

    expect(units.map(line)).toEqual([
      '2026-12-18:MISSED:user-a',
      '2026-12-19:MISSED:user-a',
      '2026-12-20:MISSED:user-a',
      '2026-12-21:MISSED:user-a',
    ]);
  });

  it('SHOULD count a DONE or SKIPPED ONCE AND never an overdue one', () => {
    const once = dailyFamilyTask({
      frequency: { kind: RoutineFrequencyKind.ONCE },
      id: 'once',
      startDate: '2026-12-21',
    });
    const overdue = dailyFamilyTask({
      frequency: { kind: RoutineFrequencyKind.ONCE },
      id: 'once-2',
      startDate: '2026-12-20',
    });
    const marks = [reportMark('once', '2026-12-21', RoutineMarkStatus.SKIPPED)];
    const { units } = run({ from: '2026-12-14', marks, tasks: [once, overdue] });

    expect(units.map((unit) => `${unit.taskId}:${unit.outcome}`)).toEqual(['once:SKIPPED']);
  });

  it('SHOULD give the same states as the 182 outcomes of the same window', () => {
    const task = dailyFamilyTask({ startDate: '2026-12-10' });
    const marks = [
      reportMark('task-1', '2026-12-15'),
      reportMark('task-1', '2026-12-16', RoutineMarkStatus.SKIPPED),
    ];
    const { units } = run({ from: '2026-12-10', marks, tasks: [task] });
    const window = historyWindow({
      archivedAt: null,
      routineArchivedAt: null,
      scheduleChangedOn: null,
      startDate: task.startDate,
      timeZone: REPORT_ZONE,
      today: REPORT_TODAY,
    });
    const clock: LocalClock = REPORT_CLOCK;
    const expected = countedOutcomes({
      clock,
      marks,
      task,
      window: { ...window, lowerBound: '2026-12-10' },
    })
      .filter((outcome) => outcome.closed)
      .map((outcome) => `${outcome.date}:${outcome.state}`);

    expect(units.map((unit) => `${unit.date}:${unit.outcome}`)).toEqual(expected);
  });
});

describe('buildReportUnits weeks', () => {
  const gym = weeklyTask({ startDate: '2026-11-02' });

  it('SHOULD date a missed week at its Sunday AND own it by the Monday turn', () => {
    const marks = [reportMark('task-1', '2026-12-15'), reportMark('task-1', '2026-12-17')];
    const { entries, units } = run({ marks, tasks: [gym] });
    const week = units.find((unit) => unit.kind === 'WEEK' && unit.date === '2026-12-20');

    expect(week).toMatchObject({ outcome: 'MISSED', ownerUserId: 'user-a' });
    expect(entries.filter((entry) => entry.date === '2026-12-20')).toHaveLength(2);
  });

  it('SHOULD count the current week only once on goal AND list the ended weeks', () => {
    const below = run({ marks: [reportMark('task-1', '2026-12-21')], tasks: [gym] });
    const goal = run({
      marks: ['2026-12-21', '2026-12-22', '2026-12-23'].map((day) => reportMark('task-1', day)),
      tasks: [gym],
    });

    expect(below.units.map((unit) => unit.date)).toEqual(['2026-12-20']);
    expect(goal.units.map(line)).toEqual(['2026-12-20:MISSED:user-a', '2026-12-27:DONE:user-a']);
  });

  it('SHOULD read a past period week as ended AND keep a January Sunday dated January', () => {
    const past = run({
      from: '2026-12-01',
      marks: [
        reportMark('task-1', '2026-12-29'),
        reportMark('task-1', '2026-12-30'),
        reportMark('task-1', '2026-12-31'),
      ],
      tasks: [gym],
      until: '2026-12-31',
    });

    expect(past.units.find((unit) => unit.date === '2027-01-03')).toMatchObject({
      outcome: 'DONE',
    });
    expect(past.units.find((unit) => unit.date === '2026-12-06')).toMatchObject({
      outcome: 'MISSED',
    });
  });

  it('SHOULD not count a week that starts before the task', () => {
    const { units } = run({ from: '2026-12-14', tasks: [weeklyTask({ startDate: '2026-12-16' })] });

    expect(units.map((unit) => unit.date)).toEqual([]);
  });

  it('SHOULD leave a skipped mark out of the entries AND out of the goal', () => {
    const marks = [
      reportMark('task-1', '2026-12-15', RoutineMarkStatus.SKIPPED),
      reportMark('task-1', '2026-12-16'),
    ];
    const { entries, units } = run({ marks, tasks: [gym] });

    expect(units.find((unit) => unit.date === '2026-12-20')?.outcome).toBe('MISSED');
    expect(entries).toHaveLength(1);
  });
});

describe('buildReportUnits entries', () => {
  it('SHOULD give one entry per DONE occurrence with the mark weight or the task weight', () => {
    const task = dailyFamilyTask({ startDate: '2026-12-21', weight: 3 });
    const marks = [
      reportMark('task-1', '2026-12-21', RoutineMarkStatus.DONE, { weight: 5 }),
      reportMark('task-1', '2026-12-22'),
      reportMark('task-1', '2026-12-23', RoutineMarkStatus.SKIPPED),
    ];
    const { entries } = run({ from: '2026-12-21', marks, tasks: [task] });

    expect(entries.map((entry) => `${entry.date}:${entry.weight}`)).toEqual([
      '2026-12-21:5',
      '2026-12-22:3',
    ]);
  });

  it('SHOULD flag no unowned task WHEN every family task has an owner', () => {
    expect(
      run({ from: '2026-12-21', tasks: [dailyFamilyTask({ startDate: '2026-12-21' })] })
        .unownedTasks,
    ).toBe(false);
  });

  it('SHOULD keep a missing author as null on the unit AND on the entry', () => {
    const task = dailyFamilyTask({ startDate: '2026-12-21' });
    const marks = [reportMark('task-1', '2026-12-21', RoutineMarkStatus.DONE, { doneById: null })];
    const { entries, units } = run({ from: '2026-12-21', marks, tasks: [task] });

    expect(units[0].doneById).toBeNull();
    expect(entries[0].doneById).toBeNull();
  });

  it('SHOULD end a window on the earlier of the task and the routine archive days', () => {
    const task = dailyFamilyTask({
      archivedAt: new Date('2026-12-22T15:00:00.000Z'),
      routine: {
        ...dailyFamilyTask().routine,
        archivedAt: new Date('2026-12-20T15:00:00.000Z'),
      },
      startDate: '2026-12-18',
    });
    const reversed = dailyFamilyTask({
      archivedAt: new Date('2026-12-20T15:00:00.000Z'),
      routine: {
        ...dailyFamilyTask().routine,
        archivedAt: new Date('2026-12-22T15:00:00.000Z'),
      },
      startDate: '2026-12-18',
    });

    expect(run({ from: '2026-12-18', tasks: [task] }).units.map((unit) => unit.date)).toEqual([
      '2026-12-18',
      '2026-12-19',
    ]);
    expect(run({ from: '2026-12-18', tasks: [reversed] }).units).toHaveLength(2);
  });

  it('SHOULD read a weekly task of a past period one day further AND give a personal week no weight', () => {
    const personalWeekly = personalDaily({
      frequency: weeklyTask().frequency,
      startDate: '2026-11-02',
    });
    const { entries, units } = run({
      from: '2026-11-30',
      marks: [reportMark('task-1', '2026-12-01')],
      tasks: [personalWeekly],
      until: '2026-12-13',
    });

    expect(units.some((unit) => unit.kind === 'WEEK')).toBe(true);
    expect(units.find((unit) => unit.kind === 'WEEK')?.ownerUserId).toBe('user-a');
    expect(entries.every((entry) => entry.weight === null)).toBe(true);
  });
});
