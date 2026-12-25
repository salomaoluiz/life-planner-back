import { attach } from '@routine/domain/service/FloatingSchedule';
import { floatingTask } from '@routine/domain/service/FloatingSchedule/fixtures';

import { MISSED_CASES } from './fixtures';
import { isMissed, missedDay } from './index';

describe('missedDay', () => {
  it.each(MISSED_CASES)('SHOULD compute the missed day: $name', (item) => {
    const result = missedDay(item.task, item.dueDate);

    expect(result?.day ?? null).toBe(item.expectedDay);
    expect(result?.by ?? null).toBe(item.expectedBy);
  });
});

describe('isMissed', () => {
  it.each(MISSED_CASES)('SHOULD decide: $name', (item) => {
    expect(
      isMissed({
        clock: { today: item.today },
        dueDate: item.dueDate,
        mark: null,
        task: item.task,
      }),
    ).toBe(item.missed);
  });

  it('SHOULD never flag a marked occurrence', () => {
    const item = MISSED_CASES[0];

    expect(
      isMissed({
        clock: { today: item.today },
        dueDate: item.dueDate,
        mark: { status: 'DONE' },
        task: item.task,
      }),
    ).toBe(false);
  });

  it('SHOULD flip exactly on the missed day, not the day before', () => {
    const item = MISSED_CASES[0];

    expect(
      isMissed({
        clock: { today: '2026-12-22' },
        dueDate: item.dueDate,
        mark: null,
        task: item.task,
      }),
    ).toBe(false);
    expect(
      isMissed({
        clock: { today: '2026-12-23' },
        dueDate: item.dueDate,
        mark: null,
        task: item.task,
      }),
    ).toBe(true);
  });
});

describe('a task counting from the last time done', () => {
  const task = attach(floatingTask({ lastDoneBefore: '2026-08-12' }), []);

  it.each(['2026-11-13', '2026-11-19', '2027-02-20'])('SHOULD never be missed on %s', (today) => {
    expect(isMissed({ clock: { today }, dueDate: '2026-11-12', mark: null, task })).toBe(false);
  });

  it('SHOULD have no missed day', () => {
    expect(missedDay(task, '2026-11-12')).toBeNull();
  });
});
