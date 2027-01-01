import { RecurrenceUnit, RoutineFrequencyKind } from '@routine/domain/enum';
import { TaskFrequency } from '@routine/domain/value-object/TaskFrequency';

import { planEligibility, seriesRule } from './index';

const month: TaskFrequency = {
  interval: 6,
  kind: RoutineFrequencyKind.INTERVAL,
  unit: RecurrenceUnit.MONTH,
};

describe('planEligibility', () => {
  it('SHOULD accept DAY, MONTH and YEAR interval tasks', () => {
    expect(planEligibility(month)).toEqual({ ok: true });
    expect(planEligibility({ ...month, unit: RecurrenceUnit.DAY } as TaskFrequency)).toEqual({
      ok: true,
    });
    expect(planEligibility({ ...month, unit: RecurrenceUnit.YEAR } as TaskFrequency)).toEqual({
      ok: true,
    });
  });

  it('SHOULD refuse ONCE and TIMES_PER_WEEK with reason FREQUENCY', () => {
    expect(planEligibility({ kind: RoutineFrequencyKind.ONCE })).toEqual({
      ok: false,
      reason: 'FREQUENCY',
    });
    expect(planEligibility({ kind: RoutineFrequencyKind.TIMES_PER_WEEK, timesPerWeek: 3 })).toEqual(
      { ok: false, reason: 'FREQUENCY' },
    );
  });

  it('SHOULD accept a WEEK task with no weekday or one weekday AND refuse two with reason WEEKDAYS', () => {
    function week(weekdays: number[]): TaskFrequency {
      return {
        interval: 1,
        kind: RoutineFrequencyKind.INTERVAL,
        unit: RecurrenceUnit.WEEK,
        weekdays,
      };
    }

    expect(planEligibility(week([]))).toEqual({ ok: true });
    expect(planEligibility(week([2]))).toEqual({ ok: true });
    expect(planEligibility(week([1, 3]))).toEqual({ ok: false, reason: 'WEEKDAYS' });
  });
});

describe('seriesRule', () => {
  it('SHOULD copy the unit and the interval of an interval task AND give null for the others', () => {
    expect(seriesRule(month)).toEqual({ interval: 6, unit: RecurrenceUnit.MONTH });
    expect(seriesRule({ kind: RoutineFrequencyKind.ONCE })).toBeNull();
  });
});
