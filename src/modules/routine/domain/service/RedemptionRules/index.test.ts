import { RoutineRedemptionStatus } from '@routine/domain/enum';

import { assertEnough, assertOpen, canCancel, canConfirm } from './index';

describe('RedemptionRules', () => {
  const open = { requestedById: 'u1', status: RoutineRedemptionStatus.REQUESTED };

  it('SHOULD let another member confirm AND refuse the requester', () => {
    expect(canConfirm(open, 'u2')).toBe('OK');
    expect(canConfirm(open, 'u1')).toBe('OWN_REQUEST');
  });

  it('SHOULD NOT change a request that is not open', () => {
    const done = { ...open, status: RoutineRedemptionStatus.CONFIRMED };

    expect(canConfirm(done, 'u2')).toBe('NOT_OPEN');
    expect(canCancel(done, 'u1')).toBe('NOT_OPEN');
    expect(() => assertOpen(done)).toThrow(
      expect.objectContaining({ code: 'REDEMPTION_NOT_OPEN' }),
    );
    expect(() => assertOpen(open)).not.toThrow();
  });

  it('SHOULD let only the requester cancel', () => {
    expect(canCancel(open, 'u1')).toBe('OK');
    expect(canCancel(open, 'u2')).toBe('NOT_REQUESTER');
    expect(canCancel({ ...open, requestedById: null }, 'u2')).toBe('NOT_REQUESTER');
  });

  it('SHOULD refuse 300 points WHEN 220 are available AND accept an exact amount', () => {
    expect(() => assertEnough(220, 300)).toThrow(
      expect.objectContaining({ code: 'NOT_ENOUGH_POINTS', details: { available: 220 } }),
    );
    expect(() => assertEnough(220, 220)).not.toThrow();
  });
});
