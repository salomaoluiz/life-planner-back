import { Prisma, StockShoppingList, StockShoppingListRow } from '@db/client';
import { ShoppingRowWithItem } from '@stock/data/repository/datasource/IShoppingListDatasource';

import { ShoppingListMapper } from './index';

const date = new Date('2026-11-10T00:00:00.000Z');
const list = {
  created_at: date,
  currency: 'BRL',
  id: 'l',
  is_default: true,
  name: 'Mercado',
  owner: 'FAMILY',
  owner_id: 'f',
  status: 'ARCHIVED',
  updated_at: date,
} as unknown as StockShoppingList;
const row = {
  created_at: date,
  created_by: null,
  description: null,
  estimated_unit_price_cents: null,
  id: 'r',
  item_id: 'i',
  list_id: 'l',
  origin: 'AUTO_EDITED',
  quantity: new Prisma.Decimal('6.5'),
  unit: null,
  updated_at: date,
} as unknown as StockShoppingListRow;

it('SHOULD map a list', () => {
  expect(ShoppingListMapper.toList(list)).toMatchObject({
    currency: 'BRL',
    isDefault: true,
    owner: 'FAMILY',
    status: 'ARCHIVED',
  });
});

it('SHOULD map an item row (nulls become undefined, decimals numbers)', () => {
  expect(ShoppingListMapper.toRow(row)).toMatchObject({
    itemId: 'i',
    origin: 'AUTO_EDITED',
    quantity: 6.5,
  });
  expect(ShoppingListMapper.toRow(row).description).toBeUndefined();
});

it('SHOULD map a text row and a record with the item quantity summed from its lots', () => {
  const text = {
    ...row,
    description: 'Candle',
    estimated_unit_price_cents: 1800,
    item_id: null,
    origin: 'MANUAL',
    unit: 'unit',
  } as unknown as StockShoppingListRow;

  expect(ShoppingListMapper.toRow(text)).toMatchObject({
    description: 'Candle',
    estimatedUnitPriceCents: 1800,
    unit: 'unit',
  });

  const record = ShoppingListMapper.toRecord({
    ...row,
    item: {
      brands: [
        {
          created_at: date,
          estimated_unit_price_cents: 489,
          id: 'b1',
          is_default: false,
          item_id: 'i',
          name: 'Italac',
          updated_at: date,
        },
      ],
      category_id: 'c',
      description: 'Milk',
      forecast_daily_rate: null,
      forecast_min_date: null,
      forecast_status: null,
      forecast_waste_ratio_90d: null,
      id: 'i',
      ideal_quantity: new Prisma.Decimal(8),
      lots: [{ quantity: new Prisma.Decimal('0.1') }, { quantity: new Prisma.Decimal('0.2') }],
      min_quantity: null,
      movements: [{ brand_id: 'b1' }],
      owner: 'USER',
      owner_id: 'u',
      price_history: [
        {
          brand_id: 'b1',
          date,
          market: { name: 'Mercado A' },
          market_id: 'm1',
          unit: 'unit',
          unit_price_cents: 429,
        },
        {
          brand_id: 'b1',
          date,
          market: { name: 'Mercado A' },
          market_id: 'm1',
          unit: 'kilogram',
          unit_price_cents: 9999,
        },
      ],
      unit: 'unit',
    },
    list,
  } as unknown as ShoppingRowWithItem);

  expect(record.item).toMatchObject({
    categoryId: 'c',
    description: 'Milk',
    idealQuantity: 8,
    lastEntryBrandId: 'b1',
    minQuantity: undefined,
    quantity: 0.3,
  });
  expect(record.item?.brands).toMatchObject([{ estimatedUnitPriceCents: 489, id: 'b1' }]);
  expect(record.item?.pricePoints).toEqual([
    { brandId: 'b1', date, marketId: 'm1', marketName: 'Mercado A', unitPriceCents: 429 },
  ]);
  expect(record.list.id).toBe('l');
  expect(
    ShoppingListMapper.toRecord({ ...row, item: null, list } as unknown as ShoppingRowWithItem)
      .item,
  ).toBeUndefined();
});

describe('forecast of a scheduled item (spec 186)', () => {
  function item(status: null | string) {
    return {
      ...row,
      item: {
        brands: [],
        description: 'Dog food',
        forecast_daily_rate: new Prisma.Decimal('0.2'),
        forecast_min_date: date,
        forecast_status: status,
        forecast_waste_ratio_90d: null,
        id: 'i',
        ideal_quantity: null,
        lots: [],
        min_quantity: null,
        movements: [],
        owner: 'USER',
        owner_id: 'u',
        price_history: [],
        unit: 'kilogram',
      },
      list,
    } as unknown as ShoppingRowWithItem;
  }

  it.each(['OK', 'SCHEDULED'])('SHOULD expose the rate and the minimum date WHEN %s', (status) => {
    expect(ShoppingListMapper.toRecord(item(status)).item?.forecast).toMatchObject({
      dailyRate: 0.2,
      minDate: date,
    });
  });

  it('SHOULD hide them WHEN the forecast has no rate', () => {
    expect(ShoppingListMapper.toRecord(item('INSUFFICIENT_DATA')).item?.forecast).toMatchObject({
      dailyRate: undefined,
      minDate: undefined,
    });
  });
});
