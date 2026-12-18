import { mocks, setup } from './index.mocks';

describe('parseLooseAmount', () => {
  it.each([
    ['12.34', 1234],
    ['12,34', 1234],
    ['R$ 12,34', 1234],
    ['R$12.34', 1234],
    ['r$ 1.234,56', 123456],
    ['1.234,56', 123456],
    ['1.234.567,89', 123456789],
    ['1,234.56', 123456],
    ['1.234', 123400],
    ['12.345', 1234500],
    ['1.234.567', 123456700],
    ['12', 1200],
    ['12,5', 1250],
    ['12.5', 1250],
    ['0,50', 50],
    ['100.000.000,00', mocks.maxCents],
  ])('SHOULD parse the string %p as %p cents', (input, expected) => {
    expect(setup.parseLooseAmount(input)).toBe(expected);
  });

  it.each([
    ['zero', '0'],
    ['zero with decimals', '0,00'],
    ['negative', '-12,34'],
    ['plus sign', '+12,34'],
    ['empty', ''],
    ['blank', '   '],
    ['currency only', 'R$ '],
    ['letters', '12 reais'],
    ['inner spaces', '1 234,56'],
    ['three decimal digits after comma', '12,345'],
    ['three digits after zero dot', '0.123'],
    ['bad dot grouping', '1.23,45'],
    ['bad leading group', '1234.567'],
    ['trailing separator', '12,'],
    ['leading separator', ',50'],
    ['more than the limit', '100.000.000,01'],
    ['way over the limit', '999.999.999,00'],
  ])('SHOULD reject the string %s (%p)', (_label, input) => {
    expect(setup.parseLooseAmount(input)).toBeNull();
  });

  it.each([
    [12.34, 1234],
    [12, 1200],
    [0.5, 50],
    [100000000, mocks.maxCents],
    [1e-2, 1],
  ])('SHOULD parse the number %p as %p cents', (input, expected) => {
    expect(setup.parseLooseAmount(input)).toBe(expected);
  });

  it.each([
    ['zero', 0],
    ['negative', -1],
    ['more than two decimals', 12.345],
    ['over the limit', 100000000.01],
    ['not a number', Number.NaN],
    ['infinity', Number.POSITIVE_INFINITY],
  ])('SHOULD reject the number %s (%p)', (_label, input) => {
    expect(setup.parseLooseAmount(input)).toBeNull();
  });

  it('SHOULD keep floating point tolerance for two-decimal numbers', () => {
    expect(setup.parseLooseAmount(1.15)).toBe(115);
    expect(setup.parseLooseAmount(0.29)).toBe(29);
  });
});
