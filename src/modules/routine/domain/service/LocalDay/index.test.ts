import {
  addDays,
  clockIn,
  daysBetween,
  periodsBetween,
  periodStart,
  resolveTimeZone,
  weekBounds,
} from './index';

describe('LocalDay', () => {
  it('SHOULD read the clock of Tokyo, one day ahead of UTC at 16:30Z', () => {
    expect(clockIn('Asia/Tokyo', new Date('2026-12-21T16:30:00.000Z'))).toEqual({
      minutes: 90,
      today: '2026-12-22',
    });
  });

  it('SHOULD read the clock of Los Angeles one day behind UTC', () => {
    expect(clockIn('America/Los_Angeles', new Date('2026-12-22T03:30:00.000Z'))).toEqual({
      minutes: 19 * 60 + 30,
      today: '2026-12-21',
    });
  });

  it('SHOULD show midnight as minute 0 AND fall back to Sao Paulo on an invalid zone', () => {
    expect(clockIn('America/Sao_Paulo', new Date('2026-12-21T03:00:00.000Z'))).toEqual({
      minutes: 0,
      today: '2026-12-21',
    });
    expect(clockIn('Nowhere/City', new Date('2026-12-21T15:00:00.000Z'))).toEqual({
      minutes: 12 * 60,
      today: '2026-12-21',
    });
  });

  it('SHOULD resolve a valid zone AND the default for an invalid one', () => {
    expect(resolveTimeZone('Asia/Tokyo')).toBe('Asia/Tokyo');
    expect(resolveTimeZone('Nowhere/City')).toBe('America/Sao_Paulo');
  });

  it('SHOULD add days across month AND year ends', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(daysBetween('2026-12-21', '2026-12-28')).toBe(7);
  });

  it('SHOULD return the Monday to Sunday week of any day', () => {
    expect(weekBounds('2026-12-23')).toEqual({ from: '2026-12-21', to: '2026-12-27' });
    expect(weekBounds('2026-12-21')).toEqual({ from: '2026-12-21', to: '2026-12-27' });
    expect(weekBounds('2026-12-27')).toEqual({ from: '2026-12-21', to: '2026-12-27' });
  });

  it('SHOULD start a period on the Monday or on the first of the month', () => {
    expect(periodStart('2026-12-27', 'WEEK')).toBe('2026-12-21');
    expect(periodStart('2027-01-03', 'WEEK')).toBe('2026-12-28');
    expect(periodStart('2026-12-27', 'MONTH')).toBe('2026-12-01');
  });

  it('SHOULD count whole periods across a year boundary, negative backwards', () => {
    expect(periodsBetween('2026-12-21', '2027-01-04', 'WEEK')).toBe(2);
    expect(periodsBetween('2026-12-27', '2026-12-28', 'WEEK')).toBe(1);
    expect(periodsBetween('2027-01-04', '2026-12-21', 'WEEK')).toBe(-2);
    expect(periodsBetween('2026-12-31', '2027-01-01', 'MONTH')).toBe(1);
    expect(periodsBetween('2027-02-01', '2026-11-30', 'MONTH')).toBe(-3);
  });
});
