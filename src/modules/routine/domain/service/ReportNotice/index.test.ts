import { ReportKind } from '@routine/domain/enum';
import { ReportUnit } from '@routine/domain/service/ReportOccurrences';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { noticeNumbers, periodsEndingBefore } from './index';

function unit(outcome: ReportUnit['outcome'], ownerUserId: null | string): ReportUnit {
  return {
    ahead: false,
    daysEarly: null,
    date: '2026-12-21',
    doneById: null,
    kind: 'OCCURRENCE',
    outcome,
    ownerUserId,
    routineId: 'r',
    routineOwner: OwnerType.FAMILY,
    taskId: 't',
  };
}

describe('periodsEndingBefore', () => {
  it('SHOULD give the week that ended on Sunday on a Monday', () => {
    expect(periodsEndingBefore('2026-12-28')).toEqual([
      { end: '2026-12-27', kind: ReportKind.WEEK, start: '2026-12-21' },
    ]);
  });

  it('SHOULD give the month that ended on day 1', () => {
    expect(periodsEndingBefore('2027-01-01')).toEqual([
      { end: '2026-12-31', kind: ReportKind.MONTH, start: '2026-12-01' },
    ]);
  });

  it('SHOULD give the week then the month on a Monday the 1st', () => {
    expect(periodsEndingBefore('2027-02-01').map((period) => period.kind)).toEqual([
      'WEEK',
      'MONTH',
    ]);
    expect(periodsEndingBefore('2027-02-01')[1]).toMatchObject({
      end: '2027-01-31',
      start: '2027-01-01',
    });
  });

  it('SHOULD give nothing on any other day', () => {
    expect(periodsEndingBefore('2026-12-15')).toEqual([]);
  });
});

describe('noticeNumbers', () => {
  it('SHOULD sum the owner units AND read the viewer own rate', () => {
    const units = [
      ...Array.from({ length: 3 }, () => unit('DONE', 'me')),
      unit('MISSED', 'other'),
      unit('SKIPPED', 'me'),
    ];

    expect(noticeNumbers({ personal: false, units, viewerId: 'me' })).toEqual({
      done: 3,
      missed: 1,
      mine: 100,
      rate: 75,
    });
  });

  it('SHOULD answer mine null without a closed own turn AND on a personal routine', () => {
    const units = [unit('DONE', 'other')];

    expect(noticeNumbers({ personal: false, units, viewerId: 'me' }).mine).toBeNull();
    expect(
      noticeNumbers({ personal: true, units: [unit('DONE', 'me')], viewerId: 'me' }).mine,
    ).toBeNull();
  });
});
