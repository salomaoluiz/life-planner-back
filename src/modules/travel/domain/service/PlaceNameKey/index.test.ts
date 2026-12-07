import { placeNameKey } from './index';

describe('placeNameKey', () => {
  it('SHOULD ignore case, accents and extra spaces', () => {
    expect(placeNameKey('  Comida  ')).toBe('comida');
    expect(placeNameKey('Vinícolas  do   Douro')).toBe('vinicolas do douro');
    expect(placeNameKey('COMIDA')).toBe(placeNameKey('comida'));
  });
});
