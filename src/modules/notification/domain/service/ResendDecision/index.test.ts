import { ResendCandidate } from '@notification/domain/entity/NotificationEntity';

import { decideResend } from './index';

// 12:00 in São Paulo
const now = new Date('2026-11-30T15:00:00Z');
const candidate: ResendCandidate = {
  delivery: {} as never,
  localDate: '2026-11-30',
  quietEndMinute: 420,
  quietStartMinute: 1320,
  resendCount: 0,
  stop: false,
  timeZone: 'America/Sao_Paulo',
};

it('SHOULD send WHEN nothing stops it', () => {
  expect(decideResend(candidate, now)).toBe('SEND');
});

it('SHOULD drop WHEN the database says stop (confirmed, read or app opened)', () => {
  expect(decideResend({ ...candidate, stop: true }, now)).toBe('DROP');
});

it("SHOULD drop a notice of another local day (yesterday's, or today's already ended in the user's zone)", () => {
  expect(decideResend({ ...candidate, localDate: '2026-11-29' }, now)).toBe('DROP');
  // 00:30 UTC on the 1st is still the 30th (21:30) in São Paulo: same day, so it is sent
  expect(decideResend(candidate, new Date('2026-12-01T00:30:00Z'))).toBe('SEND');
  expect(decideResend(candidate, new Date('2026-12-01T04:00:00Z'))).toBe('DROP');
});

it('SHOULD drop WHEN the resend time falls inside the quiet hours (crossing midnight)', () => {
  // 22:30 São Paulo
  expect(decideResend(candidate, new Date('2026-12-01T01:30:00Z'))).toBe('DROP');
  // 21:59 São Paulo is outside
  expect(decideResend(candidate, new Date('2026-12-01T00:59:00Z'))).toBe('SEND');
});

it('SHOULD ignore quiet hours WHEN start and end are equal', () => {
  expect(
    decideResend(
      { ...candidate, quietEndMinute: 0, quietStartMinute: 0 },
      new Date('2026-12-01T01:30:00Z'),
    ),
  ).toBe('SEND');
});
