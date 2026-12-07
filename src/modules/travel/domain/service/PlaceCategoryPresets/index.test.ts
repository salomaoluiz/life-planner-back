import { PLACE_CATEGORY_PRESETS, presetByKey, presetLanguage } from './index';

describe('PlaceCategoryPresets', () => {
  it('SHOULD list the seven suggested categories with unique keys', () => {
    expect(PLACE_CATEGORY_PRESETS.map((preset) => preset.key)).toEqual([
      'FOOD',
      'ATTRACTION',
      'NATURE',
      'SHOPPING',
      'TOUR',
      'NIGHTLIFE',
      'BEACH',
    ]);
    PLACE_CATEGORY_PRESETS.forEach((preset) => {
      expect(preset.color).toMatch(/^#[0-9A-F]{6}$/);
      expect(preset.names['en-US'].length).toBeLessThanOrEqual(40);
    });
  });

  it('SHOULD find a preset by key AND pick the language of the header', () => {
    expect(presetByKey('FOOD')?.names['pt-BR']).toBe('Comida');
    expect(presetByKey('NOPE')).toBeUndefined();
    expect(presetLanguage('pt-BR,pt;q=0.9')).toBe('pt-BR');
    expect(presetLanguage('fr')).toBe('en-US');
    expect(presetLanguage(undefined)).toBe('en-US');
  });
});
