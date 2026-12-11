import { PackingQuantityMode } from '@travel/domain/enum';

import { getPackingPreset } from './index';

describe('PackingPresets', () => {
  it('SHOULD hold 48 items in four categories with the fixed quantities', () => {
    const preset = getPackingPreset('BASIC', 'pt-BR');

    expect(preset.name).toBe('Mala básica');
    expect(preset.items).toHaveLength(48);
    expect(new Set(preset.items.map((item) => item.category)).size).toBe(4);
    expect(preset.items.find((item) => item.name === 'Calcinhas')).toMatchObject({
      quantity: 15,
      quantityMode: PackingQuantityMode.FIXED,
    });
    expect(preset.items.find((item) => item.name === 'Tops')?.quantity).toBe(10);
    expect(preset.items.find((item) => item.name === 'Meias')?.quantity).toBe(4);
    expect(preset.items.find((item) => item.name === 'Tablet')?.quantityMode).toBe(
      PackingQuantityMode.NONE,
    );
  });
  it('SHOULD write the items in English for en-US', () => {
    const preset = getPackingPreset('BASIC', 'en-US');

    expect(preset.name).toBe('Basic bag');
    expect(preset.items[0]).toMatchObject({ category: 'Clothes', name: 'Panties' });
  });
});
