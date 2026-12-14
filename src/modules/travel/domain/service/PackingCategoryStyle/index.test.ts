import { categoryStyle, compareCategories } from './index';

describe('PackingCategoryStyle', () => {
  it('SHOULD style a preset category AND a free one in grey after the presets', () => {
    expect(categoryStyle('roupas')).toMatchObject({
      icon: 'tshirt-crew',
      order: 0,
      preset: 'CLOTHES',
    });
    expect(categoryStyle('afazeres')).toMatchObject({ color: '#9AA0A6', order: 10, preset: null });
  });
  it('SHOULD order presets first, then free names alphabetically', () => {
    const list = [
      { category: 'Zeta', categoryKey: 'zeta' },
      { category: 'Remédios', categoryKey: 'remedios' },
      { category: 'Afazeres', categoryKey: 'afazeres' },
      { category: 'Roupas', categoryKey: 'roupas' },
    ];

    expect([...list].sort(compareCategories).map((entry) => entry.category)).toEqual([
      'Roupas',
      'Remédios',
      'Afazeres',
      'Zeta',
    ]);
  });
});
