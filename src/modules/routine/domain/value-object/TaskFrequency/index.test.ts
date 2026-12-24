import { RoutineErrorCode } from '@routine/domain/enum';

import { parseTaskFrequency } from './index';

const refused = expect.objectContaining({ code: RoutineErrorCode.FREQUENCY_INVALID });

describe('parseTaskFrequency', () => {
  it('SHOULD accept every valid shape', () => {
    expect(parseTaskFrequency({ interval: 1, kind: 'INTERVAL', unit: 'DAY' })).toEqual({
      interval: 1,
      kind: 'INTERVAL',
      unit: 'DAY',
    });
    expect(
      parseTaskFrequency({ interval: 2, kind: 'INTERVAL', unit: 'WEEK', weekdays: [5, 1, 3] }),
    ).toEqual({ interval: 2, kind: 'INTERVAL', unit: 'WEEK', weekdays: [1, 3, 5] });
    expect(parseTaskFrequency({ interval: 24, kind: 'INTERVAL', unit: 'MONTH' })).toBeDefined();
    expect(parseTaskFrequency({ kind: 'TIMES_PER_WEEK', timesPerWeek: 6 })).toEqual({
      kind: 'TIMES_PER_WEEK',
      timesPerWeek: 6,
    });
    expect(parseTaskFrequency({ kind: 'ONCE' })).toEqual({ kind: 'ONCE' });
  });

  it.each([
    ['null', null],
    ['an array', []],
    ['an unknown kind', { kind: 'X' }],
    ['7 times a week', { kind: 'TIMES_PER_WEEK', timesPerWeek: 7 }],
    ['0 times a week', { kind: 'TIMES_PER_WEEK', timesPerWeek: 0 }],
    ['DAY 0', { interval: 0, kind: 'INTERVAL', unit: 'DAY' }],
    ['DAY 366', { interval: 366, kind: 'INTERVAL', unit: 'DAY' }],
    ['MONTH 25', { interval: 25, kind: 'INTERVAL', unit: 'MONTH' }],
    ['YEAR 11', { interval: 11, kind: 'INTERVAL', unit: 'YEAR' }],
    ['an unknown unit', { interval: 1, kind: 'INTERVAL', unit: 'HOUR' }],
    ['a fractional interval', { interval: 1.5, kind: 'INTERVAL', unit: 'DAY' }],
    ['weekdays on DAY', { interval: 1, kind: 'INTERVAL', unit: 'DAY', weekdays: [1] }],
    ['WEEK without weekdays', { interval: 1, kind: 'INTERVAL', unit: 'WEEK' }],
    ['empty weekdays', { interval: 1, kind: 'INTERVAL', unit: 'WEEK', weekdays: [] }],
    ['weekday 8', { interval: 1, kind: 'INTERVAL', unit: 'WEEK', weekdays: [8] }],
    ['duplicated weekdays', { interval: 1, kind: 'INTERVAL', unit: 'WEEK', weekdays: [1, 1] }],
    ['ONCE with extra fields', { interval: 1, kind: 'ONCE' }],
  ])('SHOULD refuse %s with FREQUENCY_INVALID', (_name, raw) => {
    expect(() => parseTaskFrequency(raw)).toThrow(refused);
  });

  describe('floating (spec 185)', () => {
    it('SHOULD give a WEEK interval no fixed weekdays', () => {
      expect(
        parseTaskFrequency({ interval: 2, kind: 'INTERVAL', unit: 'WEEK' }, { floating: true }),
      ).toEqual({ interval: 2, kind: 'INTERVAL', unit: 'WEEK', weekdays: [] });
    });

    it('SHOULD refuse weekdays on a floating WEEK interval with FREQUENCY_INVALID', () => {
      expect(() =>
        parseTaskFrequency(
          { interval: 2, kind: 'INTERVAL', unit: 'WEEK', weekdays: [1] },
          { floating: true },
        ),
      ).toThrow(refused);
    });

    it('SHOULD accept the other units', () => {
      expect(
        parseTaskFrequency({ interval: 90, kind: 'INTERVAL', unit: 'DAY' }, { floating: true }),
      ).toEqual({ interval: 90, kind: 'INTERVAL', unit: 'DAY' });
    });

    it.each([
      ['TIMES_PER_WEEK', { kind: 'TIMES_PER_WEEK', timesPerWeek: 2 }],
      ['ONCE', { kind: 'ONCE' }],
    ])('SHOULD refuse %s with SCHEDULE_MODE_NOT_ALLOWED', (_name, raw) => {
      expect(() => parseTaskFrequency(raw, { floating: true })).toThrow(
        expect.objectContaining({ code: RoutineErrorCode.SCHEDULE_MODE_NOT_ALLOWED }),
      );
    });

    it('SHOULD keep requiring weekdays without the option', () => {
      expect(() => parseTaskFrequency({ interval: 1, kind: 'INTERVAL', unit: 'WEEK' })).toThrow(
        refused,
      );
    });
  });
});
