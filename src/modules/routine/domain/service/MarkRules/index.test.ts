import { RoutineErrorCode, RoutineFrequencyKind, RoutineSkipReasonKey } from '@routine/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { assertDate, assertDoneBy, markId, markWindow, normalizeSkip } from './index';

const clock = { minutes: 600, today: '2026-12-21' };
const base = {
  clock,
  endDate: null,
  frequencyKind: RoutineFrequencyKind.INTERVAL,
  isDue: true,
  startDate: '2026-01-01',
};

function code(work: () => void): string | undefined {
  try {
    work();
  } catch (error) {
    return (error as { code: string }).code;
  }

  return undefined;
}

describe('MarkRules.markWindow', () => {
  it('SHOULD span seven days each way', () => {
    expect(markWindow('2026-12-21')).toEqual({ from: '2026-12-14', to: '2026-12-28' });
  });
});

describe('MarkRules.assertDate', () => {
  it('SHOULD accept the window edges AND refuse one day beyond', () => {
    expect(code(() => assertDate({ ...base, dueDate: '2026-12-14' }))).toBeUndefined();
    expect(code(() => assertDate({ ...base, dueDate: '2026-12-28' }))).toBeUndefined();
    expect(code(() => assertDate({ ...base, dueDate: '2026-12-13' }))).toBe(
      RoutineErrorCode.MARK_DATE_OUT_OF_RANGE,
    );
    expect(code(() => assertDate({ ...base, dueDate: '2026-12-29' }))).toBe(
      RoutineErrorCode.MARK_DATE_OUT_OF_RANGE,
    );
  });

  it('SHOULD accept a ONCE occurrence 20 days ago but never one 8 days ahead', () => {
    const once = { ...base, frequencyKind: RoutineFrequencyKind.ONCE };

    expect(code(() => assertDate({ ...once, dueDate: '2026-12-01' }))).toBeUndefined();
    expect(code(() => assertDate({ ...once, dueDate: '2026-12-29' }))).toBe(
      RoutineErrorCode.MARK_DATE_OUT_OF_RANGE,
    );
  });

  it('SHOULD refuse a date outside the task start AND end dates', () => {
    expect(
      code(() => assertDate({ ...base, dueDate: '2026-12-20', startDate: '2026-12-21' })),
    ).toBe(RoutineErrorCode.MARK_DATE_OUT_OF_RANGE);
    expect(code(() => assertDate({ ...base, dueDate: '2026-12-22', endDate: '2026-12-21' }))).toBe(
      RoutineErrorCode.MARK_DATE_OUT_OF_RANGE,
    );
  });

  it('SHOULD refuse a date the schedule does not hold, except for TIMES_PER_WEEK', () => {
    expect(code(() => assertDate({ ...base, dueDate: '2026-12-20', isDue: false }))).toBe(
      RoutineErrorCode.MARK_DATE_NOT_DUE,
    );
    expect(
      code(() =>
        assertDate({
          ...base,
          dueDate: '2026-12-20',
          frequencyKind: RoutineFrequencyKind.TIMES_PER_WEEK,
          isDue: false,
        }),
      ),
    ).toBeUndefined();
  });
});

describe('MarkRules.assertDoneBy', () => {
  it('SHOULD allow only the owner on a personal routine', () => {
    const input = { memberIds: null, ownerType: OwnerType.USER, ownerUserId: 'u1' };

    expect(code(() => assertDoneBy({ ...input, doneById: 'u1' }))).toBeUndefined();
    expect(code(() => assertDoneBy({ ...input, doneById: 'u2' }))).toBe(
      RoutineErrorCode.MARK_DONE_BY_INVALID,
    );
  });

  it('SHOULD allow only an accepted member on a family routine', () => {
    const input = { memberIds: ['u1', 'u2'], ownerType: OwnerType.FAMILY, ownerUserId: 'f1' };

    expect(code(() => assertDoneBy({ ...input, doneById: 'u2' }))).toBeUndefined();
    expect(code(() => assertDoneBy({ ...input, doneById: 'u3' }))).toBe(
      RoutineErrorCode.MARK_DONE_BY_INVALID,
    );
  });
});

describe('MarkRules.markId', () => {
  it('SHOULD be stable AND differ per date AND per task', () => {
    expect(markId('task-1', '2026-12-21')).toBe(markId('task-1', '2026-12-21'));
    expect(markId('task-1', '2026-12-21')).not.toBe(markId('task-1', '2026-12-22'));
    expect(markId('task-1', '2026-12-21')).not.toBe(markId('task-2', '2026-12-21'));
    expect(markId('task-1', '2026-12-21')).toMatch(/^[0-9a-f-]{36}$/);
  });
});

describe('MarkRules.normalizeSkip', () => {
  it('SHOULD accept 200 characters AND refuse 201', () => {
    expect(normalizeSkip(undefined, 'a'.repeat(200)).text).toHaveLength(200);
    expect(code(() => normalizeSkip(undefined, 'a'.repeat(201)))).toBe(
      RoutineErrorCode.SKIP_REASON_TOO_LONG,
    );
  });

  it('SHOULD trim the text, turn blanks into null AND keep the key', () => {
    expect(normalizeSkip(undefined, '   ')).toEqual({ key: null, text: null });
    expect(normalizeSkip(RoutineSkipReasonKey.NO_TIME, '  no time  ')).toEqual({
      key: RoutineSkipReasonKey.NO_TIME,
      text: 'no time',
    });
    expect(normalizeSkip(undefined, undefined)).toEqual({ key: null, text: null });
  });
});
