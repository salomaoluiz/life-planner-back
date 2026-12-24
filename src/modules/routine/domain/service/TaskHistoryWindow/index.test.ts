import { HistoryPeriod, RoutineErrorCode } from '@routine/domain/enum';

import { assertMonthInRange, historyPeriodStart, historyWindow, monthRange } from './index';

const base = {
  archivedAt: null,
  routineArchivedAt: null,
  scheduleChangedOn: null,
  startDate: '2026-12-18',
  timeZone: 'America/Sao_Paulo',
  today: '2026-12-24',
};

describe('TaskHistoryWindow', () => {
  it('SHOULD count from the start date, or from the schedule change when later', () => {
    expect(historyWindow(base).countFrom).toBe('2026-12-18');
    expect(historyWindow({ ...base, scheduleChangedOn: '2026-12-20' }).countFrom).toBe(
      '2026-12-20',
    );
    expect(historyWindow({ ...base, scheduleChangedOn: '2026-12-01' }).countFrom).toBe(
      '2026-12-18',
    );
  });

  it('SHOULD set the lookback start one year back plus one day', () => {
    expect(historyWindow(base).lookbackStart).toBe('2025-12-25');
  });

  it('SHOULD use the count from as the lower bound of a young task', () => {
    expect(historyWindow(base)).toMatchObject({
      lowerBound: '2026-12-18',
      lowerBoundIsLookback: false,
    });
  });

  it('SHOULD use the lookback as the lower bound of an old task', () => {
    expect(historyWindow({ ...base, startDate: '2025-01-01' })).toMatchObject({
      lowerBound: '2025-12-25',
      lowerBoundIsLookback: true,
    });
  });

  it('SHOULD freeze at the archive date in the viewer zone', () => {
    const window = historyWindow({
      ...base,
      archivedAt: new Date('2026-11-30T03:30:00.000Z'),
      startDate: '2026-10-01',
    });

    expect(window.archivedOn).toBe('2026-11-30');
    expect(window.countUntil).toBe('2026-11-30');
    expect(window.lookbackStart).toBe('2025-12-01');
  });

  it('SHOULD read the day before UTC midnight in the zone', () => {
    expect(
      historyWindow({
        ...base,
        archivedAt: new Date('2026-11-30T02:30:00.000Z'),
        startDate: '2026-10-01',
      }).archivedOn,
    ).toBe('2026-11-29');
  });

  it('SHOULD use the earlier of the task and routine archive dates', () => {
    const window = historyWindow({
      ...base,
      archivedAt: new Date('2026-12-10T12:00:00.000Z'),
      routineArchivedAt: new Date('2026-12-05T12:00:00.000Z'),
      startDate: '2026-10-01',
    });

    expect(window.archivedOn).toBe('2026-12-05');
    expect(window.countUntil).toBe('2026-12-05');
  });

  it('SHOULD cap the month range at 12 months back and at the archive month', () => {
    expect(monthRange({ countUntil: '2026-12-24', startDate: '2020-01-01' })).toEqual({
      firstMonth: '2025-12',
      lastMonth: '2026-12',
    });
    expect(monthRange({ countUntil: '2026-12-24', startDate: '2026-09-15' })).toEqual({
      firstMonth: '2026-09',
      lastMonth: '2026-12',
    });
    expect(monthRange({ countUntil: '2026-11-30', startDate: '2026-09-15' }).lastMonth).toBe(
      '2026-11',
    );
  });

  it('SHOULD refuse a month outside the range with MONTH_OUT_OF_RANGE', () => {
    const range = { firstMonth: '2025-12', lastMonth: '2026-12' };

    expect(() => assertMonthInRange('2025-12', range)).not.toThrow();
    expect(() => assertMonthInRange('2026-12', range)).not.toThrow();
    expect(() => assertMonthInRange('2024-01', range)).toThrow(
      expect.objectContaining({ code: RoutineErrorCode.MONTH_OUT_OF_RANGE }),
    );
    expect(() => assertMonthInRange('2027-01', range)).toThrow(
      expect.objectContaining({ code: RoutineErrorCode.MONTH_OUT_OF_RANGE }),
    );
  });

  it('SHOULD cut the 30 days at the count from of a young task', () => {
    expect(historyPeriodStart(HistoryPeriod.D30, historyWindow(base))).toEqual({
      cutByCountFrom: true,
      from: '2026-12-18',
    });
  });

  it('SHOULD start the periods at the nominal day for an old task', () => {
    const window = historyWindow({ ...base, startDate: '2025-01-01' });

    expect(historyPeriodStart(HistoryPeriod.D30, window)).toEqual({
      cutByCountFrom: false,
      from: '2026-11-25',
    });
    expect(historyPeriodStart(HistoryPeriod.D90, window).from).toBe('2026-09-26');
    expect(historyPeriodStart(HistoryPeriod.M12, window)).toEqual({
      cutByCountFrom: false,
      from: '2025-12-25',
    });
  });
});
