import { MarkLite } from '@routine/domain/entity/RoutineTaskMarkEntity';
import { taskFixture } from '@routine/domain/entity/mocks/routine.fixture';
import {
  RecurrenceUnit,
  RoutineFrequencyKind,
  RoutineMarkStatus,
} from '@routine/domain/enum';
import { historyWindow } from '@routine/domain/service/TaskHistoryWindow';
import { OutcomeTask } from './index';

export const TODAY = '2026-12-24';
export const CLOCK = { minutes: 600, today: TODAY };

// "Take out the trash": Monday, Wednesday and Friday, since 2026-11-02.
export function trash(overrides: Partial<OutcomeTask> = {}): OutcomeTask {
  return taskFixture({ startDate: '2026-11-02', ...overrides });
}
export function daily(overrides: Partial<OutcomeTask> = {}): OutcomeTask {
  return taskFixture({
    frequency: { interval: 1, kind: RoutineFrequencyKind.INTERVAL, unit: RecurrenceUnit.DAY },
    startDate: '2026-12-01',
    ...overrides,
  });
}
export function goal(target: number, overrides: Partial<OutcomeTask> = {}): OutcomeTask {
  return taskFixture({
    frequency: { kind: RoutineFrequencyKind.TIMES_PER_WEEK, timesPerWeek: target },
    startDate: '2026-11-02',
    ...overrides,
  });
}
export function done(dueDate: string, doneOn: string = dueDate): MarkLite {
  return { doneOn, dueDate, status: RoutineMarkStatus.DONE, taskId: 'task-1' };
}
export function skipped(dueDate: string): MarkLite {
  return { doneOn: dueDate, dueDate, status: RoutineMarkStatus.SKIPPED, taskId: 'task-1' };
}
export function windowOf(
  task: OutcomeTask,
  extra: { archivedAt?: Date; today?: string } = {},
) {
  return historyWindow({
    archivedAt: extra.archivedAt ?? null,
    routineArchivedAt: null,
    scheduleChangedOn: task.scheduleChangedOn,
    startDate: task.startDate,
    timeZone: 'America/Sao_Paulo',
    today: extra.today ?? TODAY,
  });
}
