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
