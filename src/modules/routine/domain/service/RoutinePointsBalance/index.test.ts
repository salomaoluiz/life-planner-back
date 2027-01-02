import { balanceOf } from './index';

describe('RoutinePointsBalance', () => {
  it('SHOULD subtract the reserved points from the balance to get the available ones', () => {
    expect(balanceOf({ earned: 390, reserved: 120, spent: 50 })).toEqual({
      available: 220,
      balance: 340,
      reserved: 120,
    });
  });

  it('SHOULD allow a negative balance AND a negative available amount', () => {
    expect(balanceOf({ earned: 35, reserved: 0, spent: 50 })).toEqual({
      available: -15,
      balance: -15,
      reserved: 0,
    });
    expect(balanceOf({ earned: 10, reserved: 30, spent: 0 }).available).toBe(-20);
  });
});
