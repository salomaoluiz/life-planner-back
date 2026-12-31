import { taskFixture } from '@routine/domain/entity/mocks/routine.fixture';
import {
  RecurrenceUnit,
  RoutineFrequencyKind,
  RoutineMarkStatus,
  RoutineScheduleMode,
} from '@routine/domain/enum';
import { openDateOf } from '@routine/domain/service/RoutineSchedule';

import { attachFloating } from './index';

const floating = taskFixture({
  frequency: { interval: 3, kind: RoutineFrequencyKind.INTERVAL, unit: RecurrenceUnit.MONTH },
  id: 'floating',
  lastDoneBefore: '2026-08-12',
  scheduleMode: RoutineScheduleMode.FROM_LAST_DONE,
  startDate: '2026-08-12',
});
const calendar = taskFixture({ id: 'calendar' });
function mark(taskId: string, dueDate: string, doneOn = dueDate) {
  return { doneOn, dueDate, status: RoutineMarkStatus.DONE, taskId };
}

describe('attachFloating', () => {
  it('SHOULD return the same array when no task counts from the last time done', () => {
    const tasks = [calendar];

    expect(attachFloating(tasks, [mark('calendar', '2026-12-01')])).toBe(tasks);
  });

  it('SHOULD attach only the floating task, with the marks of that task', () => {
    const [first, second] = attachFloating(
      [floating, calendar],
      [mark('floating', '2026-11-12', '2026-12-20'), mark('calendar', '2026-12-30')],
    );

    expect(openDateOf(first)).toBe('2027-03-20');
    expect(second).toBe(calendar);
  });

  it('SHOULD fall back to the last done before without marks', () => {
    expect(openDateOf(attachFloating([floating], [])[0])).toBe('2026-11-12');
  });
});
