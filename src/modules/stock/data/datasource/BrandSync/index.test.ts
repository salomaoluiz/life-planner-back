import { ConflictException, UnprocessableEntityException } from '@nestjs/common';

import { Prisma } from '@db/client';

import { assertBarcodeFree, insertBrand, isUniqueViolation, withBrands } from './index';

const item = { id: 'item', owner: 'USER' as const, owner_id: 'owner' };
function client(overrides: Record<string, unknown> = {}) {
  return {
    stockBrandBarcode: { findFirst: jest.fn().mockResolvedValue(null) },
    stockItem: {},
    stockItemBrand: {
      create: jest.fn().mockResolvedValue({ id: 'brand' }),
      findMany: jest.fn().mockResolvedValue([]),
    },
    ...overrides,
  } as never as Parameters<typeof assertBarcodeFree>[0] & Parameters<typeof insertBrand>[0];
}
function unique() {
  return new Prisma.PrismaClientKnownRequestError('unique', { clientVersion: 'x', code: 'P2002' });
}

describe('assertBarcodeFree', () => {
  it('SHOULD answer 409 with the item and the brand that hold the code', async () => {
    const holder = {
      brand: { id: 'b', item: { description: 'Leite', id: 'i' }, name: 'Italac' },
      brand_id: 'b',
    };
    const db = client({ stockBrandBarcode: { findFirst: jest.fn().mockResolvedValue(holder) } });

    await expect(assertBarcodeFree(db, 'USER', 'owner', '789')).rejects.toThrow(ConflictException);
  });

  it('SHOULD accept the brand that already holds the code', async () => {
    const holder = {
      brand: { id: 'b', item: { description: 'Leite', id: 'i' }, name: 'I' },
      brand_id: 'b',
    };
    const db = client({ stockBrandBarcode: { findFirst: jest.fn().mockResolvedValue(holder) } });

    await expect(assertBarcodeFree(db, 'USER', 'owner', '789', 'b')).resolves.toBeUndefined();
  });
});

describe('insertBrand', () => {
  it('SHOULD create the brand with its barcode in the item owner', async () => {
    const db = client();

    await insertBrand(db, item, { barcode: '789', name: 'Italac' });

    expect(db.stockItemBrand.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        barcodes: { create: { code: '789', owner: 'USER', owner_id: 'owner' } },
        is_default: false,
        item_id: 'item',
        name: 'Italac',
      }),
    });
  });

  it('SHOULD answer 422 BRAND_DUPLICATE WHEN the unique index fires', async () => {
    const db = client({
      stockItemBrand: { create: jest.fn().mockRejectedValue(unique()), findMany: jest.fn() },
    });

    await expect(insertBrand(db, item, { name: 'Italac' })).rejects.toThrow(
      UnprocessableEntityException,
    );
  });

  it('SHOULD re-throw other errors', async () => {
    const db = client({
      stockItemBrand: {
        create: jest.fn().mockRejectedValue(new Error('boom')),
        findMany: jest.fn(),
      },
    });

    await expect(insertBrand(db, item, { name: 'Italac' })).rejects.toThrow('boom');
  });
});

describe('withBrands', () => {
  it('SHOULD read the brands of all items in one statement and group them', async () => {
    const db = client({
      stockItemBrand: {
        create: jest.fn(),
        findMany: jest.fn().mockResolvedValue([
          { id: 'b1', item_id: 'a' },
          { id: 'b2', item_id: 'b' },
        ]),
      },
    });
    const result = await withBrands(db, [{ id: 'a' }, { id: 'b' }], false);

    expect(db.stockItemBrand.findMany).toHaveBeenCalledTimes(1);
    expect(result.map((entry) => entry.brands.map((brand) => brand.id))).toEqual([['b1'], ['b2']]);
  });

  it('SHOULD skip the statement WHEN there are no items', async () => {
    const db = client();

    expect(await withBrands(db, [], true)).toEqual([]);
    expect(db.stockItemBrand.findMany).not.toHaveBeenCalled();
  });
});

it('isUniqueViolation SHOULD only match P2002', () => {
  expect(isUniqueViolation(unique())).toBe(true);
  expect(isUniqueViolation(new Error('x'))).toBe(false);
});
