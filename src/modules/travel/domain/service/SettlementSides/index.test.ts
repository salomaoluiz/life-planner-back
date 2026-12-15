import { HOUSEHOLD_KEY } from '@travel/domain/enum';
import { isInternal, resolveSide } from '@travel/domain/service/SettlementSides';

const groups = [
  { key: HOUSEHOLD_KEY, name: null, travelerIds: ['m1'] },
  { key: 'GROUP:g1', name: 'Ana e Pedro', travelerIds: ['t1', 't2'] },
  { key: 'TRAVELER:t3', name: null, travelerIds: ['t3'] },
];

describe('SettlementSides', () => {
  it('household flag wins over the travelers', () => {
    expect(resolveSide({ household: true, travelerIds: ['t3'] }, groups)).toBe(HOUSEHOLD_KEY);
  });

  it('resolves to the current group of the first traveler', () => {
    expect(resolveSide({ household: false, travelerIds: ['t2'] }, groups)).toBe('GROUP:g1');
    expect(resolveSide({ household: false, travelerIds: ['t3'] }, groups)).toBe('TRAVELER:t3');
  });

  it('returns null when the traveler is in no group', () => {
    expect(resolveSide({ household: false, travelerIds: ['gone'] }, groups)).toBeNull();
  });

  it('is internal when both sides resolve to the same group', () => {
    expect(isInternal('GROUP:g1', 'GROUP:g1')).toBe(true);
    expect(isInternal('GROUP:g1', HOUSEHOLD_KEY)).toBe(false);
    expect(isInternal(null, null)).toBe(false);
  });
});
