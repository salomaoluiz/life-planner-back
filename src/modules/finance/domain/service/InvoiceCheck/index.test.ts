import {
  averageEstimateRate,
  baseFromRate,
  confirmValue,
  groupTotals,
  iofFor,
  isValidIofBp,
} from './index';

const ROWS = [8640, 2800, 1490, 2250, 960];

describe('InvoiceCheck', () => {
  it('computes the bases of "same rate" mode half up', () => {
    expect(ROWS.map((amount) => baseFromRate(amount, 'EUR', '6.28'))).toEqual([
      54259, 17584, 9357, 14130, 6029,
    ]);
  });

  it('computes the IOF per row and the confirmed value', () => {
    expect(iofFor(54259, 350)).toBe(1899);
    expect(iofFor(9357, 350)).toBe(327);
    expect(iofFor(100, 0)).toBe(0);
    expect(confirmValue(54259, 350)).toEqual({ base: 54259, iof: 1899, value: 56158 });
  });

  it('sums the rounded rows of the group', () => {
    const rows = ROWS.map((originalAmount) => ({
      base: baseFromRate(originalAmount, 'EUR', '6.28'),
      estimated: Math.round(originalAmount * 6.2),
      iofBp: 350,
      originalAmount,
    }));
    const totals = groupTotals(rows, 'EUR');

    expect(totals).toMatchObject({
      base: 101359,
      differenceBp: 483,
      effectiveRate: '6.499752',
      iof: 3547,
      real: 104906,
    });
    expect(totals.estimated).toBe(100068);
    expect(totals.difference).toBe(4838);
  });

  it('handles an empty or zero group', () => {
    expect(groupTotals([], 'EUR')).toMatchObject({ differenceBp: 0, effectiveRate: null, real: 0 });
  });

  it('averages the estimate rate of the group', () => {
    expect(averageEstimateRate([{ originalAmount: 1000, value: 6200 }], 'EUR')).toBe('6.200000');
    expect(averageEstimateRate([], 'EUR')).toBeNull();
  });

  it('validates the IOF range', () => {
    expect(isValidIofBp(0)).toBe(true);
    expect(isValidIofBp(2000)).toBe(true);
    expect(isValidIofBp(2001)).toBe(false);
    expect(isValidIofBp(1.5)).toBe(false);
  });
});
