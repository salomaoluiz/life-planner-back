import { mocks, setup } from './index.mocks';

describe('normalizeInboxText', () => {
  it('SHOULD strip accents, lower case and trim', () => {
    expect(setup.normalizeInboxText('  Cartão AZUL ')).toBe('cartao azul');
    expect(setup.normalizeInboxText('Conta Corrente')).toBe('conta corrente');
    expect(setup.normalizeInboxText('CARTÃO')).toBe(setup.normalizeInboxText('cartao'));
  });
});

describe('matchSource', () => {
  it('SHOULD prefer an exact match ignoring accent and case', () => {
    expect(setup.matchSource('cartao azul', mocks.candidates)).toBe('card-1');
    expect(setup.matchSource('  CARTÃO AZUL ', mocks.candidates)).toBe('card-1');
    expect(setup.matchSource('Cartão Azul Empresarial', mocks.candidates)).toBe('card-2');
  });

  it('SHOULD match a unique contains in either direction', () => {
    expect(setup.matchSource('Conta', mocks.candidates)).toBe('account-1');
    expect(setup.matchSource('Cartão Azul *1234', mocks.candidates)).toBe('card-1');
  });

  it('SHOULD return undefined when the contains is ambiguous', () => {
    expect(setup.matchSource('Cartão', mocks.candidates)).toBeUndefined();
  });

  it('SHOULD return undefined when nothing matches or the text is empty', () => {
    expect(setup.matchSource('Nubank', mocks.candidates)).toBeUndefined();
    expect(setup.matchSource('   ', mocks.candidates)).toBeUndefined();
    expect(setup.matchSource('Cartão Azul', [])).toBeUndefined();
    expect(setup.matchSource('Cartão Azul', [{ id: 'x', name: '   ' }])).toBeUndefined();
  });
});
