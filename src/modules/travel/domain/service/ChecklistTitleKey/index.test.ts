import { checklistTitleKey } from './index';

describe('checklistTitleKey', () => {
  it('SHOULD ignore accents, case and extra spaces', () => {
    expect(checklistTitleKey('  Passaporte   VÁLIDO ')).toBe('passaporte valido');
  });
  it('SHOULD keep different titles different', () => {
    expect(checklistTitleKey('Seguro viagem')).not.toBe(checklistTitleKey('Seguro'));
  });
});
