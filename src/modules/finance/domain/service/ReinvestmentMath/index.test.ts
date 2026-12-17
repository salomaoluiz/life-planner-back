import { mocks, setup } from './index.mocks';

describe('ceil50', () => {
  it.each([
    [0, 0],
    [1, mocks.stepCents],
    [4999, mocks.stepCents],
    [5000, mocks.stepCents],
    [5001, 10000],
    [28000, 30000],
    [30000, 30000],
  ])('SHOULD round %p cents up to %p cents', (input, expected) => {
    expect(setup.ceil50(input)).toBe(expected);
  });
});

describe('reinvestmentAmount', () => {
  it.each([
    [12000, 0, 15000],
    [16000, 0, 20000],
    [28000, 0, 30000],
    [31000, 30000, 5000],
    [30000, 30000, 0],
    [28000, 35000, 0],
    [0, 0, 0],
  ])(
    'SHOULD compute the open amount for total %p and already recorded %p as %p',
    (total, alreadyRecorded, expected) => {
      expect(setup.reinvestmentAmount(total, alreadyRecorded)).toBe(expected);
    },
  );
});

describe('reinvestmentDescription', () => {
  it.each([
    ['2026-12', 'pt-BR', false, 'Reinvestimento dez/2026'],
    ['2026-12', 'pt-BR', true, 'Reinvestimento dez/2026 (complemento)'],
    ['2026-01', 'pt-BR', false, 'Reinvestimento jan/2026'],
    ['2026-08', 'pt-BR', false, 'Reinvestimento ago/2026'],
    ['2026-12', 'en-US', false, 'Reinvestment Dec 2026'],
    ['2026-12', 'en-US', true, 'Reinvestment Dec 2026 (top-up)'],
    ['2026-02', 'en-US', false, 'Reinvestment Feb 2026'],
    ['2026-09', 'en-US', false, 'Reinvestment Sep 2026'],
  ])('SHOULD format %p in %s (topUp %s) as %p', (month, locale, topUp, expected) => {
    expect(
      setup.reinvestmentDescription(month, locale as 'en-US' | 'pt-BR', topUp as boolean),
    ).toBe(expected);
  });

  it('SHOULD cover every short month name in both locales', () => {
    const pt = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
    const en = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

    for (let month = 1; month <= 12; month += 1) {
      const monthIso = `2026-${String(month).padStart(2, '0')}`;

      expect(setup.reinvestmentDescription(monthIso, 'pt-BR', false)).toBe(
        `Reinvestimento ${pt[month - 1]}/2026`,
      );
      expect(setup.reinvestmentDescription(monthIso, 'en-US', false)).toBe(
        `Reinvestment ${en[month - 1]} 2026`,
      );
    }
  });

  it.each(['2026-13', '2026-00', '2026-12-01', 'bad'])(
    'SHOULD reject the invalid month %p',
    (monthIso) => {
      expect(() => setup.reinvestmentDescription(monthIso, 'pt-BR', false)).toThrow(RangeError);
    },
  );
});

describe('month bounds', () => {
  it('SHOULD return the first and last day of the month', () => {
    expect(setup.firstDayOfMonth('2026-12')).toBe('2026-12-01');
    expect(setup.lastDayOfMonth('2026-12')).toBe('2026-12-31');
    expect(setup.lastDayOfMonth('2026-04')).toBe('2026-04-30');
    expect(setup.lastDayOfMonth('2026-01')).toBe('2026-01-31');
  });

  it('SHOULD handle February in regular and leap years', () => {
    expect(setup.lastDayOfMonth('2026-02')).toBe('2026-02-28');
    expect(setup.lastDayOfMonth('2024-02')).toBe('2024-02-29');
  });

  it('SHOULD reject an invalid month', () => {
    expect(() => setup.firstDayOfMonth('2026-13')).toThrow(RangeError);
    expect(() => setup.lastDayOfMonth('2026-00')).toThrow(RangeError);
  });
});
