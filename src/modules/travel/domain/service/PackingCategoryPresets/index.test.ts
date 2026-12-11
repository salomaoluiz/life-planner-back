import { findPresetByCategoryKey, getPresetLabel, PACKING_CATEGORY_PRESETS } from './index';

describe('PackingCategoryPresets', () => {
  it('SHOULD hold the ten presets in display order', () => {
    expect(PACKING_CATEGORY_PRESETS.map((preset) => preset.key)).toEqual([
      'CLOTHES',
      'SHOES',
      'TOILETRIES',
      'MEDICINES',
      'ELECTRONICS_DOCS',
      'ACCESSORIES',
      'BEACH',
      'COLD',
      'KIDS',
      'OTHER',
    ]);
  });
  it('SHOULD find a preset by its label key in either locale', () => {
    expect(findPresetByCategoryKey('roupas')?.key).toBe('CLOTHES');
    expect(findPresetByCategoryKey('toiletries')?.key).toBe('TOILETRIES');
    expect(findPresetByCategoryKey('calcados')?.key).toBe('SHOES');
    expect(findPresetByCategoryKey('afazeres')).toBeUndefined();
  });
  it('SHOULD give the label in the locale AND fall back to the key', () => {
    expect(getPresetLabel('MEDICINES', 'pt-BR')).toBe('Remédios');
    expect(getPresetLabel('NOPE' as never, 'en-US')).toBe('NOPE');
  });
});
