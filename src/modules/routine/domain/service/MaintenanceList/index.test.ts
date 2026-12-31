import { dayTaskFixture } from '@routine/domain/entity/mocks/routineTaskMark.fixture';
import { RecurrenceUnit, RoutineFrequencyKind, RoutineScheduleMode } from '@routine/domain/enum';

import { buildMaintenanceList } from './index';

const yearly = {
  interval: 1,
  kind: RoutineFrequencyKind.INTERVAL,
  unit: RecurrenceUnit.YEAR,
} as const;

describe('buildMaintenanceList', () => {
  it('SHOULD put a series that ended last in later with no next date', () => {
    const ended = dayTaskFixture({
      endDate: '2026-06-01',
      frequency: yearly,
      id: 'ended',
      startDate: '2026-01-01',
    });
    const open = dayTaskFixture({ frequency: yearly, id: 'open', startDate: '2027-06-01' });
    const result = buildMaintenanceList({
      lastDoneByTask: new Map(),
      tasks: [ended, open],
      today: '2026-12-24',
      windowMarks: [],
    });

    expect(result.sections.later.map((item) => item.taskId)).toEqual(['open', 'ended']);
    expect(result.sections.later[1].next).toBeNull();
    expect(result.counts).toEqual({ later: 2, overdue: 0, soon: 0 });
  });

  it('SHOULD keep the last time done off a floating task until a mark exists', () => {
    const task = dayTaskFixture({
      frequency: yearly,
      id: 't',
      lastDoneBefore: '2026-12-01',
      scheduleMode: RoutineScheduleMode.FROM_LAST_DONE,
      startDate: '2026-12-01',
    });
    const [item] = buildMaintenanceList({
      lastDoneByTask: new Map(),
      tasks: [task],
      today: '2026-12-24',
      windowMarks: [],
    }).sections.later;

    expect(item).toMatchObject({ lastDone: null, lastDoneBefore: '2026-12-01' });
  });

  it('SHOULD leave out a task that is not maintenance AND order ties by days late, name then id', () => {
    const weekly = dayTaskFixture({
      frequency: {
        interval: 1,
        kind: RoutineFrequencyKind.INTERVAL,
        unit: RecurrenceUnit.WEEK,
        weekdays: [],
      },
      id: 'weekly',
      startDate: '2026-12-01',
    });
    function late(id: string, name: string) {
      return dayTaskFixture({ frequency: yearly, id, name, startDate: '2025-12-20' });
    }
    function ended(id: string) {
      return dayTaskFixture({
        endDate: '2026-06-01',
        frequency: yearly,
        id,
        startDate: '2026-01-01',
      });
    }
    const result = buildMaintenanceList({
      lastDoneByTask: new Map(),
      tasks: [
        weekly,
        late('b', 'Same'),
        late('a', 'Same'),
        late('c', 'Other'),
        ended('e2'),
        ended('e1'),
      ],
      today: '2026-12-24',
      windowMarks: [],
    });

    expect(result.sections.overdue.map((item) => item.taskId)).toEqual(['c', 'a', 'b']);
    expect(result.sections.later.map((item) => item.taskId)).toEqual(['e1', 'e2']);
    expect(result.counts.overdue + result.counts.later + result.counts.soon).toBe(5);
  });
});
