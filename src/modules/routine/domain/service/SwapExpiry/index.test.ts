import { RoutineDayPeriod, RoutineSwapStatus, RoutineTimeKind } from '@routine/domain/enum';

import { earliest, effectiveStatus, expiresAt } from './index';

const SAO_PAULO = 'America/Sao_Paulo';

describe('SwapExpiry', () => {
  describe('expiresAt', () => {
    it('SHOULD use the exact time in the requester zone (20:00 in Sao Paulo is 23:00Z)', () => {
      expect(
        expiresAt({
          dueDate: '2026-12-25',
          time: { kind: RoutineTimeKind.EXACT, time: '20:00' },
          timeZone: SAO_PAULO,
        }).toISOString(),
      ).toBe('2026-12-25T23:00:00.000Z');
    });

    it('SHOULD use the end of the period (morning 12:00, afternoon 18:00)', () => {
      expect(
        expiresAt({
          dueDate: '2026-12-25',
          time: { kind: RoutineTimeKind.PERIOD, period: RoutineDayPeriod.MORNING },
          timeZone: SAO_PAULO,
        }).toISOString(),
      ).toBe('2026-12-25T15:00:00.000Z');
      expect(
        expiresAt({
          dueDate: '2026-12-25',
          time: { kind: RoutineTimeKind.PERIOD, period: RoutineDayPeriod.AFTERNOON },
          timeZone: SAO_PAULO,
        }).toISOString(),
      ).toBe('2026-12-25T21:00:00.000Z');
    });

    it('SHOULD use the next day 00:00 for the evening AND for any time', () => {
      const midnight = '2026-12-26T03:00:00.000Z';

      expect(
        expiresAt({
          dueDate: '2026-12-25',
          time: { kind: RoutineTimeKind.PERIOD, period: RoutineDayPeriod.EVENING },
          timeZone: SAO_PAULO,
        }).toISOString(),
      ).toBe(midnight);
      expect(
        expiresAt({
          dueDate: '2026-12-25',
          time: { kind: RoutineTimeKind.ANY },
          timeZone: SAO_PAULO,
        }).toISOString(),
      ).toBe(midnight);
    });

    it('SHOULD follow a zone that starts daylight saving time that day', () => {
      // New York 2027-03-14: 02:00 jumps to 03:00 (UTC-5 -> UTC-4). 20:00 local is 00:00Z next day.
      expect(
        expiresAt({
          dueDate: '2027-03-14',
          time: { kind: RoutineTimeKind.EXACT, time: '20:00' },
          timeZone: 'America/New_York',
        }).toISOString(),
      ).toBe('2027-03-15T00:00:00.000Z');
      // The day before is still UTC-5.
      expect(
        expiresAt({
          dueDate: '2027-03-13',
          time: { kind: RoutineTimeKind.EXACT, time: '20:00' },
          timeZone: 'America/New_York',
        }).toISOString(),
      ).toBe('2027-03-14T01:00:00.000Z');
      // The morning period end 12:00 of the DST day is already UTC-4.
      expect(
        expiresAt({
          dueDate: '2027-03-14',
          time: { kind: RoutineTimeKind.PERIOD, period: RoutineDayPeriod.MORNING },
          timeZone: 'America/New_York',
        }).toISOString(),
      ).toBe('2027-03-14T16:00:00.000Z');
    });

    it('SHOULD fall back to the default zone for an unknown one', () => {
      expect(
        expiresAt({
          dueDate: '2026-12-25',
          time: { kind: RoutineTimeKind.EXACT, time: '20:00' },
          timeZone: 'Nowhere/Land',
        }).toISOString(),
      ).toBe('2026-12-25T23:00:00.000Z');
    });
  });

  describe('earliest', () => {
    it('SHOULD return the earlier instant', () => {
      const a = new Date('2026-12-25T10:00:00.000Z');
      const b = new Date('2026-12-24T10:00:00.000Z');

      expect(earliest(a, b)).toBe(b);
      expect(earliest(b, a)).toBe(b);
    });
  });

  describe('effectiveStatus', () => {
    const expires = new Date('2026-12-25T23:00:00.000Z');

    it('SHOULD read an open request as EXPIRED at exactly expiresAt and after', () => {
      expect(effectiveStatus({ expiresAt: expires, status: RoutineSwapStatus.OPEN }, expires)).toBe(
        RoutineSwapStatus.EXPIRED,
      );
      expect(
        effectiveStatus(
          { expiresAt: expires, status: RoutineSwapStatus.OPEN },
          new Date('2026-12-25T22:59:59.999Z'),
        ),
      ).toBe(RoutineSwapStatus.OPEN);
    });

    it('SHOULD keep a resolved status', () => {
      expect(
        effectiveStatus(
          { expiresAt: expires, status: RoutineSwapStatus.ACCEPTED },
          new Date('2027-01-01'),
        ),
      ).toBe(RoutineSwapStatus.ACCEPTED);
    });
  });
});
