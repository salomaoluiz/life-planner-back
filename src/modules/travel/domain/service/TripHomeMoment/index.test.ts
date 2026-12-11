import { TripStatus } from '@travel/domain/enum';

import {
  daysBetween,
  HomeMoment,
  HomePlacement,
  momentOf,
  placementOf,
  rankHomeTrips,
} from './index';

const base = { dismissed: false, endDate: '2027-04-21', startDate: '2027-04-12' };

function trip(id: string, over: Partial<Parameters<typeof rankHomeTrips>[0][number]> = {}) {
  return {
    createdAt: new Date('2027-01-01T00:00:00Z'),
    dismissed: false,
    endDate: '2027-04-21',
    id,
    startDate: '2027-04-12',
    status: TripStatus.PLANNING,
    ...over,
  };
}

describe('momentOf', () => {
  it('SHOULD be DURING for an IN_PROGRESS trip inside its dates (inclusive)', () => {
    for (const today of ['2027-04-12', '2027-04-21']) {
      expect(momentOf({ ...base, status: TripStatus.IN_PROGRESS }, today)).toBe(HomeMoment.DURING);
    }
  });
  it('SHOULD be AFTER for an IN_PROGRESS trip past its end unless dismissed', () => {
    expect(momentOf({ ...base, status: TripStatus.IN_PROGRESS }, '2027-04-22')).toBe(
      HomeMoment.AFTER,
    );
    expect(
      momentOf({ ...base, dismissed: true, status: TripStatus.IN_PROGRESS }, '2027-04-22'),
    ).toBeNull();
  });
  it('SHOULD not show an IN_PROGRESS trip that has not started', () => {
    expect(momentOf({ ...base, status: TripStatus.IN_PROGRESS }, '2027-04-11')).toBeNull();
  });
  it('SHOULD show a DONE trip up to 7 days after its end and not 8', () => {
    expect(momentOf({ ...base, status: TripStatus.DONE }, '2027-04-28')).toBe(HomeMoment.AFTER);
    expect(momentOf({ ...base, status: TripStatus.DONE }, '2027-04-29')).toBeNull();
    expect(
      momentOf({ ...base, dismissed: true, status: TripStatus.DONE }, '2027-04-22'),
    ).toBeNull();
  });
  it('SHOULD be BEFORE for PLANNING until the end date and nothing after it', () => {
    expect(momentOf({ ...base, status: TripStatus.PLANNING }, '2027-04-21')).toBe(
      HomeMoment.BEFORE,
    );
    expect(momentOf({ ...base, status: TripStatus.PLANNING }, '2027-04-22')).toBeNull();
  });
  it('SHOULD ignore CANCELLED and IDEA', () => {
    expect(momentOf({ ...base, status: TripStatus.CANCELLED }, '2027-04-15')).toBeNull();
    expect(momentOf({ ...base, status: TripStatus.IDEA }, '2027-04-15')).toBeNull();
  });
});

describe('rankHomeTrips', () => {
  it('SHOULD order DURING, AFTER, BEFORE and keep two cards with the rest in moreCount', () => {
    const result = rankHomeTrips(
      [
        trip('b1', { endDate: '2027-06-10', startDate: '2027-06-01' }),
        trip('b2', { endDate: '2027-07-10', startDate: '2027-07-01' }),
        trip('a1', { endDate: '2027-04-10', startDate: '2027-04-01', status: TripStatus.DONE }),
        trip('d1', { status: TripStatus.IN_PROGRESS }),
      ],
      '2027-04-14',
    );

    expect(result.cards.map((card) => [card.id, card.moment])).toEqual([
      ['d1', HomeMoment.DURING],
      ['a1', HomeMoment.AFTER],
    ]);
    expect(result.moreCount).toBe(2);
  });
  it('SHOULD let only the nearest PLANNING trip compete, breaking ties by createdAt then id', () => {
    const result = rankHomeTrips(
      [
        trip('z', {
          createdAt: new Date('2027-02-01T00:00:00Z'),
          endDate: '2027-06-02',
          startDate: '2027-06-01',
        }),
        trip('y', {
          createdAt: new Date('2027-01-01T00:00:00Z'),
          endDate: '2027-06-02',
          startDate: '2027-06-01',
        }),
      ],
      '2027-04-14',
    );

    expect(result.cards.map((card) => card.id)).toEqual(['y']);
    expect(result.moreCount).toBe(1);
  });
  it('SHOULD sort AFTER trips by most recent end first and DURING by start', () => {
    const result = rankHomeTrips(
      [
        trip('a-old', { endDate: '2027-04-08', status: TripStatus.DONE }),
        trip('a-new', { endDate: '2027-04-12', status: TripStatus.DONE }),
      ],
      '2027-04-14',
    );

    expect(result.cards.map((card) => card.id)).toEqual(['a-new', 'a-old']);
  });
  it('SHOULD return nothing when no trip qualifies', () => {
    expect(rankHomeTrips([], '2027-04-14')).toEqual({ cards: [], moreCount: 0 });
  });
});

describe('placementOf', () => {
  it('SHOULD be TOP with an IN_PROGRESS card, AFTER_INVESTMENTS otherwise, null without cards', () => {
    expect(placementOf([{ status: TripStatus.IN_PROGRESS }])).toBe(HomePlacement.TOP);
    expect(placementOf([{ status: TripStatus.DONE }, { status: TripStatus.PLANNING }])).toBe(
      HomePlacement.AFTER_INVESTMENTS,
    );
    expect(placementOf([])).toBeNull();
  });
});

describe('daysBetween', () => {
  it('SHOULD count whole days', () => {
    expect(daysBetween('2027-04-14', '2027-04-15')).toBe(1);
    expect(daysBetween('2027-02-28', '2027-03-01')).toBe(1);
  });
});
