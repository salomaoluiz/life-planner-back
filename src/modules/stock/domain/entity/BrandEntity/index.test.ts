import BrandEntity from './index';

const day = new Date('2026-12-01T00:00:00.000Z');

it('SHOULD keep every property', () => {
  const brand = new BrandEntity({
    barcodes: ['7891000100103'],
    createdAt: day,
    description: 'Integral 1 L',
    id: 'brand',
    isDefault: false,
    itemId: 'item',
    name: 'Italac',
    updatedAt: day,
  });

  expect(brand).toMatchObject({ barcodes: ['7891000100103'], id: 'brand', name: 'Italac' });
});

it('SHOULD leave the optional properties undefined WHEN they are not given', () => {
  const brand = new BrandEntity({
    barcodes: [],
    createdAt: day,
    id: 'brand',
    isDefault: true,
    itemId: 'item',
    name: 'Sem marca',
    updatedAt: day,
  });

  expect(brand.archivedAt).toBeUndefined();
  expect(brand.estimatedUnitPriceCents).toBeUndefined();
  expect(brand.quantity).toBeUndefined();
});
