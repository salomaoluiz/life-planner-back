import BrandEntity from '@stock/domain/entity/BrandEntity';

import {
  brandLabel,
  canRemoveBrand,
  hasDuplicateBrand,
  preselectBrand,
  shouldHideBrands,
} from './index';

function make(overrides: { id: string } & Partial<BrandEntity>) {
  return new BrandEntity({
    barcodes: [],
    createdAt: new Date('2026-12-01T00:00:00.000Z'),
    isDefault: false,
    itemId: 'item',
    name: 'Italac',
    updatedAt: new Date('2026-12-01T00:00:00.000Z'),
    ...overrides,
  });
}

describe('brandLabel', () => {
  it('SHOULD join name and description', () => {
    expect(brandLabel({ description: 'Integral 1 L', isDefault: false, name: 'Italac' })).toBe(
      'Italac · Integral 1 L',
    );
  });

  it('SHOULD show only the name WHEN there is no description', () => {
    expect(brandLabel({ isDefault: false, name: 'Italac' })).toBe('Italac');
  });

  it('SHOULD show "Sem marca" for the default brand', () => {
    expect(brandLabel({ isDefault: true, name: 'Leite' })).toBe('Sem marca');
  });
});

describe('shouldHideBrands', () => {
  it('SHOULD hide WHEN only the default brand without a barcode exists', () => {
    expect(shouldHideBrands([make({ id: 'a', isDefault: true })])).toBe(true);
  });

  it('SHOULD show WHEN the default brand has a barcode', () => {
    expect(shouldHideBrands([make({ barcodes: ['789'], id: 'a', isDefault: true })])).toBe(false);
  });

  it('SHOULD show WHEN there are two active brands', () => {
    expect(shouldHideBrands([make({ id: 'a', isDefault: true }), make({ id: 'b' })])).toBe(false);
  });

  it('SHOULD ignore archived brands', () => {
    const archived = make({ archivedAt: new Date(), id: 'b' });

    expect(shouldHideBrands([make({ id: 'a', isDefault: true }), archived])).toBe(true);
  });
});

describe('canRemoveBrand', () => {
  it('SHOULD refuse the last active brand', () => {
    expect(canRemoveBrand([make({ id: 'a' })], 'a')).toBe(false);
  });

  it('SHOULD allow WHEN another active brand exists', () => {
    expect(canRemoveBrand([make({ id: 'a' }), make({ id: 'b' })], 'a')).toBe(true);
  });

  it('SHOULD refuse WHEN the other brand is archived', () => {
    expect(
      canRemoveBrand([make({ id: 'a' }), make({ archivedAt: new Date(), id: 'b' })], 'a'),
    ).toBe(false);
  });
});

describe('hasDuplicateBrand', () => {
  it('SHOULD match name and description ignoring case', () => {
    const brands = [make({ description: 'Integral 1 L', id: 'a' })];

    expect(hasDuplicateBrand(brands, { description: 'integral 1 l', name: 'ITALAC' })).toBe(true);
  });

  it('SHOULD allow the same name with another description', () => {
    const brands = [make({ description: 'Integral 1 L', id: 'a' })];

    expect(hasDuplicateBrand(brands, { description: 'Integral 200 ml', name: 'Italac' })).toBe(
      false,
    );
  });

  it('SHOULD ignore the brand being edited', () => {
    const brands = [make({ id: 'a' })];

    expect(hasDuplicateBrand(brands, { name: 'Italac' }, 'a')).toBe(false);
  });
});

describe('preselectBrand', () => {
  it('SHOULD pick the brand of the last entry', () => {
    const brands = [make({ id: 'a' }), make({ id: 'b', name: 'Piracanjuba' })];

    expect(preselectBrand(brands, 'b')?.id).toBe('b');
  });

  it('SHOULD fall back to the oldest active brand', () => {
    const brands = [
      make({ createdAt: new Date('2026-12-02T00:00:00.000Z'), id: 'b' }),
      make({ createdAt: new Date('2026-12-01T00:00:00.000Z'), id: 'a' }),
    ];

    expect(preselectBrand(brands, 'gone')?.id).toBe('a');
  });
});
