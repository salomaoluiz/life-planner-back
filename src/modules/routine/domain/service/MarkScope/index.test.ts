import { RecurrenceUnit, RoutineFrequencyKind, RoutineScheduleMode } from '@routine/domain/enum';

import { isOpenOlderAllowed, markScope } from './index';

const interval = {
  interval: 1,
  kind: RoutineFrequencyKind.INTERVAL,
  unit: RecurrenceUnit.DAY,
} as const;
const once = { kind: RoutineFrequencyKind.ONCE } as const;

describe('markScope', () => {
  it('SHOULD split the ONCE, the floating and the other tasks', () => {
    expect(
      markScope([
        { frequency: once, id: 'a', scheduleMode: RoutineScheduleMode.CALENDAR },
        { frequency: interval, id: 'b', scheduleMode: RoutineScheduleMode.FROM_LAST_DONE },
        { frequency: interval, id: 'c', scheduleMode: RoutineScheduleMode.CALENDAR },
      ]),
    ).toEqual({ floatingTaskIds: ['b'], onceTaskIds: ['a'] });
  });
});

describe('isOpenOlderAllowed', () => {
  it('SHOULD allow ONCE and FROM_LAST_DONE only', () => {
    expect(
      isOpenOlderAllowed({ frequency: once, scheduleMode: RoutineScheduleMode.CALENDAR }),
    ).toBe(true);
    expect(
      isOpenOlderAllowed({ frequency: interval, scheduleMode: RoutineScheduleMode.FROM_LAST_DONE }),
    ).toBe(true);
    expect(
      isOpenOlderAllowed({ frequency: interval, scheduleMode: RoutineScheduleMode.CALENDAR }),
    ).toBe(false);
  });
});
