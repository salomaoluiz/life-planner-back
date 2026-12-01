import { afterFailure, MAX_RESENDS, nextResendAt } from './index';

const now = new Date('2026-11-23T11:00:00.000Z');

it('SHOULD retry after 1, 5 and 15 minutes AND fail on the 4th attempt', () => {
  expect(afterFailure(0, now)).toEqual({
    attempts: 1,
    nextAttemptAt: new Date('2026-11-23T11:01:00.000Z'),
    status: 'PENDING',
  });
  expect(afterFailure(1, now)).toEqual({
    attempts: 2,
    nextAttemptAt: new Date('2026-11-23T11:05:00.000Z'),
    status: 'PENDING',
  });
  expect(afterFailure(2, now)).toEqual({
    attempts: 3,
    nextAttemptAt: new Date('2026-11-23T11:15:00.000Z'),
    status: 'PENDING',
  });
  expect(afterFailure(3, now)).toEqual({ attempts: 4, status: 'FAILED' });
});

it('SHOULD schedule the resends 30 min, 2 h and 4 h after the previous attempt AND stop after the 3rd', () => {
  expect(nextResendAt(0, now)).toEqual(new Date('2026-11-23T11:30:00.000Z'));
  expect(nextResendAt(1, now)).toEqual(new Date('2026-11-23T13:00:00.000Z'));
  expect(nextResendAt(2, now)).toEqual(new Date('2026-11-23T15:00:00.000Z'));
  expect(nextResendAt(3, now)).toBeUndefined();
  expect(MAX_RESENDS).toBe(3);
});
