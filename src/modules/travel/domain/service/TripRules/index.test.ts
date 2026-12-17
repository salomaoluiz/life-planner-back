import { TripTravelerEntity } from '@travel/domain/entity/TripEntity';
import { TripEstimateMode, TripGroup, TripStatus, TripTravelerKind } from '@travel/domain/enum';

import {
  checkIdeaDuration,
  checkIdeaEstimate,
  checkIdeaNotes,
  checkIdeaWhen,
  checkStatusTransition,
  checkTravelers,
  checkTripDates,
  formatCursor,
  guestNameKey,
  normalizeIdeaNotes,
  normalizeText,
  parseCursor,
  reconcileTravelers,
  statusChanged,
  tripDurationDays,
} from './index';

const member = { kind: TripTravelerKind.MEMBER, userId: 'u1' };
const guest = { kind: TripTravelerKind.GUEST, name: 'João' };
function row(overrides: Partial<TripTravelerEntity>): TripTravelerEntity {
  return {
    formerMember: false,
    id: 'r1',
    kind: TripTravelerKind.GUEST,
    name: 'João',
    travelModeOff: false,
    userId: null,
    ...overrides,
  };
}

describe('checkTripDates', () => {
  it('SHOULD accept a valid trip, a one day trip AND a 366 day trip', () => {
    expect(checkTripDates('2027-04-12', '2027-04-26')).toBeNull();
    expect(checkTripDates('2027-04-12', '2027-04-12')).toBeNull();
    expect(checkTripDates('2027-01-01', '2028-01-02')).toBeNull();
  });

  it('SHOULD refuse an end before the start AND dates out of range', () => {
    expect(checkTripDates('2027-04-12', '2027-04-11')).toBe('TRIP_DATES_INVALID');
    expect(checkTripDates('1999-12-31', '2000-01-02')).toBe('TRIP_DATES_INVALID');
    expect(checkTripDates('2100-12-30', '2101-01-01')).toBe('TRIP_DATES_INVALID');
  });

  it('SHOULD refuse a trip over 366 days', () => {
    expect(checkTripDates('2027-01-01', '2028-02-05')).toBe('TRIP_TOO_LONG');
    expect(tripDurationDays('2027-04-12', '2027-04-26')).toBe(14);
  });
});

describe('guest names', () => {
  it('SHOULD ignore case, accents AND repeated spaces', () => {
    expect(guestNameKey('JOÃO')).toBe(guestNameKey('joao'));
    expect(normalizeText('  Ana   Maria ')).toBe('Ana Maria');
  });
});

describe('checkTravelers', () => {
  it('SHOULD require one traveler', () => {
    expect(checkTravelers([], ['u1'])).toBe('TRAVELERS_REQUIRED');
  });

  it('SHOULD accept members of the owner AND refuse others', () => {
    expect(checkTravelers([member, guest], ['u1'])).toBeNull();
    expect(checkTravelers([{ ...member, userId: 'u2' }], ['u1'])).toBe('TRAVELER_NOT_MEMBER');
  });

  it('SHOULD refuse a repeated user or a repeated guest (accent-insensitive)', () => {
    expect(checkTravelers([member, member], ['u1'])).toBe('TRAVELER_DUPLICATED');
    expect(checkTravelers([guest, { ...guest, name: 'joao' }], ['u1'])).toBe('TRAVELER_DUPLICATED');
  });
});

describe('reconcileTravelers', () => {
  const existing = [
    row({ id: 'g1' }),
    row({ id: 'm1', kind: TripTravelerKind.MEMBER, name: 'Test', userId: 'u1' }),
  ];

  it('SHOULD keep the id sent, AND the id of the same member or guest name', () => {
    expect(reconcileTravelers(existing, [{ ...member, id: 'm1' }, guest])).toEqual([
      { ...member, id: 'm1' },
      { ...guest, id: 'g1' },
    ]);
    expect(reconcileTravelers(existing, [member, { ...guest, name: 'JOAO' }])).toEqual([
      { ...member, id: 'm1' },
      { ...guest, id: 'g1', name: 'JOAO' },
    ]);
  });

  it('SHOULD leave new rows without id AND never reuse an id twice or an unknown id', () => {
    expect(
      reconcileTravelers(existing, [
        { ...guest, id: 'nope' },
        { ...guest, id: 'g1', name: 'Other' },
        { ...guest, name: 'Maria' },
      ]),
    ).toEqual([
      { ...guest, id: undefined },
      { ...guest, id: 'g1', name: 'Other' },
      { ...guest, id: undefined, name: 'Maria' },
    ]);
  });
});

describe('statusChanged and the cursor', () => {
  it('SHOULD tell a status change', () => {
    expect(statusChanged({ status: TripStatus.PLANNING }, TripStatus.DONE)).toBe(true);
    expect(statusChanged({ status: TripStatus.DONE }, TripStatus.DONE)).toBe(false);
  });

  it('SHOULD parse and format the cursor of each group AND refuse a malformed one', () => {
    expect(parseCursor(TripGroup.CURRENT, '1:2027-04-12|abc')).toEqual({
      date: '2027-04-12',
      id: 'abc',
      rank: 1,
    });
    expect(parseCursor(TripGroup.PAST, '2027-04-12|abc')).toEqual({
      date: '2027-04-12',
      id: 'abc',
      rank: 0,
    });
    expect(parseCursor(TripGroup.CURRENT, '2027-04-12|abc')).toBeNull();
    expect(parseCursor(TripGroup.PAST, '1:2027-04-12|abc')).toBeNull();
    expect(parseCursor(TripGroup.PAST, 'nonsense')).toBeNull();

    const trip = { id: 'abc', startDate: '2027-04-12', status: TripStatus.IN_PROGRESS };

    expect(formatCursor(TripGroup.CURRENT, trip)).toBe('0:2027-04-12|abc');
    expect(formatCursor(TripGroup.CURRENT, { ...trip, status: TripStatus.PLANNING })).toBe(
      '1:2027-04-12|abc',
    );
    expect(formatCursor(TripGroup.PAST, trip)).toBe('2027-04-12|abc');
  });

  it('SHOULD format AND parse the IDEAS cursor (spec 164 FR 9)', () => {
    const idea = {
      createdAt: new Date('2026-12-01T10:00:00.000Z'),
      id: 'idea-1',
      status: TripStatus.IDEA,
      whenMonth: 4,
      whenYear: 2028,
    };

    expect(formatCursor(TripGroup.IDEAS, idea)).toBe('202804:2026-12-01T10:00:00.000Z|idea-1');
    expect(formatCursor(TripGroup.IDEAS, { ...idea, whenMonth: null, whenYear: 2027 })).toBe(
      '202713:2026-12-01T10:00:00.000Z|idea-1',
    );
    expect(formatCursor(TripGroup.IDEAS, { ...idea, whenMonth: null, whenYear: null })).toBe(
      'N:2026-12-01T10:00:00.000Z|idea-1',
    );
    expect(parseCursor(TripGroup.IDEAS, '202804:2026-12-01T10:00:00.000Z|idea-1')).toEqual({
      createdAt: '2026-12-01T10:00:00.000Z',
      id: 'idea-1',
      whenSort: 202804,
    });
    expect(parseCursor(TripGroup.IDEAS, 'N:2026-12-01T10:00:00.000Z|idea-1')).toEqual({
      createdAt: '2026-12-01T10:00:00.000Z',
      id: 'idea-1',
      whenSort: null,
    });
    expect(parseCursor(TripGroup.IDEAS, 'nonsense')).toBeNull();
    expect(parseCursor(TripGroup.IDEAS, 'N:not-a-date|idea-1')).toBeNull();
    expect(parseCursor(TripGroup.CURRENT, '202804:2026-12-01T10:00:00.000Z|idea-1')).toBeNull();
  });
});

describe('idea rules (spec 164)', () => {
  it('SHOULD validate when, duration, estimate AND notes', () => {
    expect(checkIdeaWhen(null, null)).toBeNull();
    expect(checkIdeaWhen(2028, 4)).toBeNull();
    expect(checkIdeaWhen(2000, 1)).toBeNull();
    expect(checkIdeaWhen(2100, 12)).toBeNull();
    expect(checkIdeaWhen(null, 4)).toBe('TRIP_IDEA_WHEN_INVALID');
    expect(checkIdeaWhen(1999, null)).toBe('TRIP_IDEA_WHEN_INVALID');
    expect(checkIdeaWhen(2101, null)).toBe('TRIP_IDEA_WHEN_INVALID');
    expect(checkIdeaWhen(2028, 0)).toBe('TRIP_IDEA_WHEN_INVALID');
    expect(checkIdeaWhen(2028, 13)).toBe('TRIP_IDEA_WHEN_INVALID');
    expect(checkIdeaWhen(2028, 1.5)).toBe('TRIP_IDEA_WHEN_INVALID');

    expect(checkIdeaDuration(null)).toBeNull();
    expect(checkIdeaDuration(1)).toBeNull();
    expect(checkIdeaDuration(366)).toBeNull();
    expect(checkIdeaDuration(0)).toBe('TRIP_IDEA_DURATION_INVALID');
    expect(checkIdeaDuration(400)).toBe('TRIP_IDEA_DURATION_INVALID');

    expect(checkIdeaEstimate(null)).toBeNull();
    expect(checkIdeaEstimate({ amount: 1, mode: TripEstimateMode.TOTAL })).toBeNull();
    expect(
      checkIdeaEstimate({ amount: 10_000_000_000, mode: TripEstimateMode.PER_PERSON }),
    ).toBeNull();
    expect(checkIdeaEstimate({ amount: 0, mode: TripEstimateMode.TOTAL })).toBe(
      'TRIP_ESTIMATE_INVALID',
    );
    expect(checkIdeaEstimate({ amount: 10_000_000_001, mode: TripEstimateMode.TOTAL })).toBe(
      'TRIP_ESTIMATE_INVALID',
    );
    expect(checkIdeaEstimate({ amount: 100, mode: 'OTHER' })).toBe('TRIP_ESTIMATE_INVALID');

    expect(normalizeIdeaNotes('  hello  ')).toBe('hello');
    expect(normalizeIdeaNotes('   ')).toBeNull();
    expect(normalizeIdeaNotes(null)).toBeNull();
    expect(checkIdeaNotes(null)).toBeNull();
    expect(checkIdeaNotes('x'.repeat(1000))).toBeNull();
    expect(checkIdeaNotes(`  ${'x'.repeat(1000)}  `)).toBeNull();
    expect(checkIdeaNotes('x'.repeat(1001))).toBe('TRIP_NOTES_TOO_LONG');
  });

  it('SHOULD allow only the status transitions around IDEA', () => {
    expect(checkStatusTransition(undefined, undefined, true)).toBeNull();
    expect(checkStatusTransition(undefined, TripStatus.IDEA, true)).toBeNull();
    expect(checkStatusTransition(undefined, TripStatus.CANCELLED, true)).toBe(
      'TRIP_STATUS_NOT_ALLOWED',
    );

    expect(checkStatusTransition(TripStatus.IDEA, TripStatus.PLANNING, false)).toBeNull();
    expect(checkStatusTransition(TripStatus.IDEA, TripStatus.IN_PROGRESS, false)).toBeNull();
    expect(checkStatusTransition(TripStatus.IDEA, TripStatus.DONE, false)).toBeNull();
    expect(checkStatusTransition(TripStatus.IDEA, TripStatus.IDEA, false)).toBeNull();
    expect(checkStatusTransition(TripStatus.IDEA, TripStatus.CANCELLED, false)).toBe(
      'TRIP_STATUS_NOT_ALLOWED',
    );
    expect(checkStatusTransition(TripStatus.PLANNING, TripStatus.IDEA, false)).toBeNull();
    expect(checkStatusTransition(TripStatus.CANCELLED, TripStatus.IDEA, false)).toBeNull();
    expect(checkStatusTransition(TripStatus.IN_PROGRESS, TripStatus.IDEA, false)).toBe(
      'TRIP_STATUS_NOT_ALLOWED',
    );
    expect(checkStatusTransition(TripStatus.DONE, TripStatus.IDEA, false)).toBe(
      'TRIP_STATUS_NOT_ALLOWED',
    );
    expect(checkStatusTransition(TripStatus.PLANNING, TripStatus.CANCELLED, false)).toBeNull();
  });
});
