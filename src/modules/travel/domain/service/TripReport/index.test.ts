import { TripStatus } from '@travel/domain/enum';

import { addDays, buildTripReport, daysBetween, phaseOf, ReportRow } from './index';

const base = {
  endDate: '2027-04-26',
  minorFactor: (currency: string) => (currency === 'JPY' ? 1 : 100),
  parents: new Map<string, null | string>([
    ['air', 'transport'],
    ['food', null],
    ['local', 'transport'],
    ['transport', null],
  ]),
  startDate: '2027-04-12',
  status: TripStatus.DONE,
  today: '2027-05-10',
  travelerCount: 4,
  tripCurrency: 'EUR',
};
function row(overrides: Partial<ReportRow>): ReportRow {
  return {
    brl: 0,
    categoryId: 'food',
    currency: 'BRL',
    date: '2027-04-13',
    original: 0,
    payerKind: 'FAMILY',
    payerUserId: null,
    system: false,
    ...overrides,
  };
}

describe('buildTripReport', () => {
  it('SHOULD divide the total by days, travelers and both, rounding down', () => {
    const report = buildTripReport({
      ...base,
      rows: [row({ brl: 2_843_000, original: 2_843_000 })],
    });

    expect(report.summary).toMatchObject({
      days: 15,
      perDay: 189_533,
      perPerson: 710_750,
      perPersonPerDay: 47_383,
      total: 2_843_000,
    });
  });

  it('SHOULD return zeros and no blocks for a trip without rows', () => {
    const report = buildTripReport({ ...base, rows: [] });

    expect(report.summary).toMatchObject({ perDay: 0, perPerson: 0, total: 0 });
    expect(report.categories).toEqual([]);
    expect(report.payers).toEqual([]);
    expect(report.partial).toBe(false);
  });

  it('SHOULD split before, during and after the dates', () => {
    const report = buildTripReport({
      ...base,
      rows: [
        row({ brl: 100, date: '2027-04-01' }),
        row({ brl: 300, date: '2027-04-12' }),
        row({ brl: 450, date: '2027-04-26' }),
        row({ brl: 7, date: '2027-04-27' }),
      ],
    });

    expect(report.phases).toEqual({ after: 7, before: 100, during: 750, duringPerDay: 50 });
  });

  it('SHOULD roll children into the root category and put system rows under no category', () => {
    const report = buildTripReport({
      ...base,
      rows: [
        row({ brl: 864, categoryId: 'air' }),
        row({ brl: 172, categoryId: 'local' }),
        row({ brl: 26, categoryId: 'food', system: true }),
      ],
    });

    expect(report.categories[0]).toMatchObject({
      amount: 1036,
      categoryId: 'transport',
      children: [
        { amount: 864, categoryId: 'air' },
        { amount: 172, categoryId: 'local' },
      ],
    });
    expect(report.categories[1]).toMatchObject({ amount: 26, categoryId: null });
  });

  it('SHOULD show the average rate of a foreign currency and BRL first', () => {
    const report = buildTripReport({
      ...base,
      rows: [
        row({ brl: 1_055_000, currency: 'EUR', original: 172_300 }),
        row({ brl: 1_788_000, original: 1_788_000 }),
      ],
    });

    expect(report.currencies).toEqual([
      { brl: 1_788_000, currency: 'BRL', original: 1_788_000, rate: null },
      { brl: 1_055_000, currency: 'EUR', original: 172_300, rate: '6.1230' },
    ]);
  });

  it('SHOULD list the family first and then each member', () => {
    const report = buildTripReport({
      ...base,
      rows: [row({ brl: 200, payerKind: 'USER', payerUserId: 'u1' }), row({ brl: 800 })],
    });

    expect(report.payers).toEqual([
      { amount: 800, bp: 8000, kind: 'FAMILY', userId: null },
      { amount: 200, bp: 2000, kind: 'USER', userId: 'u1' },
    ]);
  });

  it('SHOULD stop the days at today and give the average so far while in progress', () => {
    const report = buildTripReport({
      ...base,
      rows: [row({ brl: 900, date: '2027-04-12' }), row({ brl: 900, date: '2027-04-20' })],
      status: TripStatus.IN_PROGRESS,
      today: '2027-04-20',
    });

    expect(report.partial).toBe(true);
    expect(report.days).toHaveLength(9);
    expect(report.summary.averageSoFar).toBe(200);
  });

  it('SHOULD give no average when today is outside the dates', () => {
    const report = buildTripReport({
      ...base,
      rows: [],
      status: TripStatus.IN_PROGRESS,
      today: '2027-05-30',
    });

    expect(report.summary.averageSoFar).toBeNull();
  });

  it('SHOULD guard a trip with no travelers and a single day', () => {
    const report = buildTripReport({
      ...base,
      endDate: '2027-04-12',
      rows: [row({ brl: 90 })],
      travelerCount: 0,
    });

    expect(report.summary).toMatchObject({ days: 1, perDay: 90, perPerson: 90 });
  });
});

describe('date helpers', () => {
  it('SHOULD add days, count days and classify phases', () => {
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01');
    expect(daysBetween('2027-04-12', '2027-04-26')).toBe(14);
    expect(phaseOf('2027-04-11', '2027-04-12', '2027-04-26')).toBe('BEFORE');
    expect(phaseOf('2027-04-27', '2027-04-12', '2027-04-26')).toBe('AFTER');
    expect(phaseOf('2027-04-12', '2027-04-12', '2027-04-26')).toBe('DURING');
  });
});
