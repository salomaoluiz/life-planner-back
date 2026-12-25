import { RoutineErrorCode } from '@routine/domain/enum';
import { StockUnits } from '@stock/domain/entity/StockEntity';
import { quantityError } from '@stock/domain/service/StockQuantity';

import { assertLinks, linkQuantityError, normalizeQuantity } from './index';

const OWNER = { id: 'owner-1', type: 'FAMILY' };
const ITEMS = new Map([
  ['a', { owner: 'FAMILY', ownerId: 'owner-1', unit: 'kilogram' as const }],
  ['b', { owner: 'FAMILY', ownerId: 'owner-1', unit: 'unit' as const }],
  ['c', { owner: 'PERSONAL', ownerId: 'owner-1', unit: 'liter' as const }],
]);

function codeOf(work: () => unknown): string {
  try {
    work();
  } catch (error) {
    return (error as { code: string }).code;
  }

  return 'NONE';
}

describe('RoutineStockLinkRules', () => {
  it('SHOULD accept valid links and re-store the unit from the item', () => {
    expect(
      assertLinks(
        [
          { itemId: 'a', quantity: '0.200' },
          { itemId: 'b', quantity: 2 },
        ],
        ITEMS,
        OWNER,
      ),
    ).toEqual([
      { itemId: 'a', quantity: 0.2, unit: 'kilogram' },
      { itemId: 'b', quantity: 2, unit: 'unit' },
    ]);
  });

  it.each([
    [
      'limit',
      Array.from({ length: 6 }, (_v, index) => ({ itemId: `i${index}`, quantity: 1 })),
      RoutineErrorCode.STOCK_LINK_LIMIT,
    ],
    [
      'duplicate',
      [
        { itemId: 'a', quantity: 1 },
        { itemId: 'a', quantity: 1 },
      ],
      RoutineErrorCode.STOCK_LINK_DUPLICATE,
    ],
    ['not found', [{ itemId: 'x', quantity: 1 }], RoutineErrorCode.STOCK_ITEM_NOT_FOUND],
    ['other owner', [{ itemId: 'c', quantity: 1 }], RoutineErrorCode.STOCK_ITEM_NOT_IN_OWNER],
    ['unit decimal', [{ itemId: 'b', quantity: 1.5 }], RoutineErrorCode.STOCK_QUANTITY_INVALID],
    ['4 decimals', [{ itemId: 'a', quantity: 0.0001 }], RoutineErrorCode.STOCK_QUANTITY_INVALID],
    ['too large', [{ itemId: 'a', quantity: 1_000_001 }], RoutineErrorCode.STOCK_QUANTITY_INVALID],
    ['zero', [{ itemId: 'a', quantity: 0 }], RoutineErrorCode.STOCK_QUANTITY_INVALID],
    ['garbage', [{ itemId: 'a', quantity: 'abc' }], RoutineErrorCode.STOCK_QUANTITY_INVALID],
  ])('SHOULD refuse: %s', (_name, links, code) => {
    expect(codeOf(() => assertLinks(links, ITEMS, OWNER))).toBe(code);
  });

  it('SHOULD normalize string and number quantities', () => {
    expect(normalizeQuantity('0.200')).toBe(0.2);
    expect(normalizeQuantity(3)).toBe(3);
    expect(normalizeQuantity('1e3')).toBeNaN();
  });

  it.each([
    [StockUnits.UNIT, 1],
    [StockUnits.UNIT, 1.5],
    [StockUnits.KILOGRAM, 0.125],
    [StockUnits.KILOGRAM, 0.1255],
    [StockUnits.LITER, 12],
  ])('SHOULD agree with the stock quantity rule: %s %s', (unit, quantity) => {
    expect(linkQuantityError(unit, quantity)).toBe(quantityError(unit, quantity));
  });
});
