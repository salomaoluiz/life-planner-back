import { ReportKind } from '@routine/domain/enum';
import { ReportUnit } from '@routine/domain/service/ReportOccurrences';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { buildSeries, overviewOf, rateDelta, summarizeRoutines } from './index';

function unit(
  date: string,
  outcome: ReportUnit['outcome'],
  overrides: Partial<ReportUnit> = {},
): ReportUnit {
  return {
    ahead: false,
    date,
    daysEarly: null,
    doneById: null,
    kind: 'OCCURRENCE',
    outcome,
    ownerUserId: null,
    routineId: 'r1',
    routineOwner: OwnerType.FAMILY,
    taskId: 't1',
    ...overrides,
  };
}

describe('overviewOf AND rateDelta', () => {
  it('SHOULD sum the units with a half-up rate AND leave the rate null without a denominator', () => {
    expect(
      overviewOf([
        unit('2026-12-21', 'DONE'),
        unit('2026-12-22', 'MISSED'),
        unit('2026-12-23', 'SKIPPED'),
      ]),
    ).toEqual({
      done: 1,
      missed: 1,
      rate: 50,
      skipped: 1,
    });
    expect(overviewOf([unit('2026-12-23', 'SKIPPED')]).rate).toBeNull();
    expect(
      overviewOf([
        unit('2026-12-21', 'DONE'),
        unit('2026-12-21', 'DONE'),
        unit('2026-12-21', 'MISSED'),
      ]).rate,
    ).toBe(67);
  });

  it('SHOULD give the points between two rates, keep 0 AND answer null with a missing rate', () => {
    expect(rateDelta(88, 82)).toBe(6);
    expect(rateDelta(80, 80)).toBe(0);
    expect(rateDelta(null, 80)).toBeNull();
    expect(rateDelta(80, null)).toBeNull();
  });
});

describe('summarizeRoutines', () => {
  const routines = new Map([
    [
      'r1',
      {
        archived: false,
        color: '#111111',
        icon: 'a',
        id: 'r1',
        name: 'Zeta',
        ownerId: 'f1',
        ownerType: OwnerType.FAMILY,
      },
    ],
    [
      'r2',
      {
        archived: true,
        color: '#222222',
        icon: 'b',
        id: 'r2',
        name: 'Alpha',
        ownerId: 'u1',
        ownerType: OwnerType.USER,
      },
    ],
    [
      'r3',
      {
        archived: false,
        color: '#333333',
        icon: 'c',
        id: 'r3',
        name: 'Empty',
        ownerId: 'f1',
        ownerType: OwnerType.FAMILY,
      },
    ],
  ]);

  it('SHOULD sort by name AND list only routines with a closed unit', () => {
    const rows = summarizeRoutines(
      [unit('2026-12-21', 'DONE'), unit('2026-12-22', 'MISSED', { routineId: 'r2' })],
      routines,
    );

    expect(rows.map((row) => row.name)).toEqual(['Alpha', 'Zeta']);
    expect(rows[0]).toMatchObject({
      archived: true,
      missed: 1,
      owner: { id: 'u1', type: 'USER' },
      rate: 0,
    });
    expect(rows[1]).toMatchObject({ done: 1, rate: 100 });
  });
});

describe('buildSeries', () => {
  const today = '2026-12-24';

  it('SHOULD give seven day buckets of a week with the future ones flagged', () => {
    const series = buildSeries(
      { end: '2026-12-27', kind: ReportKind.WEEK, start: '2026-12-21' },
      [unit('2026-12-21', 'DONE'), unit('2026-12-22', 'MISSED')],
      today,
    );

    expect(series).toHaveLength(7);
    expect(series[0]).toMatchObject({ done: 1, future: false });
    expect(series[1]).toMatchObject({ future: false, missed: 1 });
    expect(series[4].future).toBe(true);
  });

  it('SHOULD put the week unit of Dec 20 in the bucket 14-20 AND drop a January Sunday', () => {
    const series = buildSeries(
      { end: '2026-12-31', kind: ReportKind.MONTH, start: '2026-12-01' },
      [
        unit('2026-12-20', 'MISSED', { kind: 'WEEK' }),
        unit('2027-01-03', 'DONE', { kind: 'WEEK' }),
      ],
      today,
    );

    expect(series.map((bucket) => bucket.from)).toEqual([
      '2026-12-01',
      '2026-12-07',
      '2026-12-14',
      '2026-12-21',
      '2026-12-28',
    ]);
    expect(series[2]).toMatchObject({ missed: 1, to: '2026-12-20' });
    expect(series.reduce((sum, bucket) => sum + bucket.done, 0)).toBe(0);
    expect(series[3].future).toBe(false);
    expect(series[4].future).toBe(true);
  });
});
