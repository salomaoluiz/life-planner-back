import { StockMapper } from './index';
import { mocks } from './index.mocks';

describe('toDomain', () => {
  it('SHOULD map every column, converting numeric(14,3) decimals to numbers and the lots', () => {
    const result = StockMapper.toDomain({ ...mocks.rawFull, lots: [mocks.rawLot] });

    expect(result).toMatchObject({
      categoryId: 'cat',
      idealQuantity: 5,
      locationId: 'loc',
      minQuantity: 1.5,
      openedShelfLifeDays: 5,
      owner: 'FAMILY',
      quickStep: 0.5,
      stockOnly: false,
      unit: 'liter',
      warnDaysClosed: 7,
      warnDaysOpened: 1,
    });
    expect(result.lots).toHaveLength(1);
    expect(result.lots[0].brandId).toBe('brand');
  });

  it('SHOULD leave nullable columns undefined AND have no lots WHEN none are loaded', () => {
    const result = StockMapper.toDomain(mocks.rawMinimal);

    expect(result.brands).toEqual([]);
    expect(result.categoryId).toBeUndefined();
    expect(result.idealQuantity).toBeUndefined();
    expect(result.minQuantity).toBeUndefined();
    expect(result.quickStep).toBeUndefined();
    expect(result.openedShelfLifeDays).toBeUndefined();
    expect(result.lots).toEqual([]);
  });
});

describe('toLot', () => {
  it('SHOULD map the decimals and dates', () => {
    expect(StockMapper.toLot(mocks.rawLot)).toMatchObject({
      itemId: 'item',
      openedAt: mocks.rawLot.opened_at,
      quantity: 0.25,
    });
  });

  it('SHOULD leave empty dates undefined', () => {
    const lot = StockMapper.toLot(mocks.rawLotMinimal);

    expect(lot.expirationDate).toBeUndefined();
    expect(lot.openedAt).toBeUndefined();
    expect(lot.purchaseDate).toBeUndefined();
  });
});

describe('toMovement', () => {
  it('SHOULD map the signed delta, reason and author', () => {
    expect(StockMapper.toMovement(mocks.rawMovement)).toMatchObject({
      note: 'note',
      quantity: -1,
      reason: 'EXPIRED',
      type: 'DISCARD',
      userId: 'user',
    });
  });

  it('SHOULD leave note, reason and author undefined WHEN null', () => {
    const movement = StockMapper.toMovement(mocks.rawMovementMinimal);

    expect(movement.note).toBeUndefined();
    expect(movement.reason).toBeUndefined();
    expect(movement.userId).toBeUndefined();
  });
});

describe('toCategory / toLocation', () => {
  it('SHOULD map a category with its parent and finance mapping', () => {
    expect(StockMapper.toCategory(mocks.rawCategory)).toMatchObject({
      color: '#F59E0B',
      financeCategoryId: 'fin',
      icon: 'cart',
      name: 'Dairy',
      parentId: 'parent',
      status: 'ACTIVE',
    });
    expect(
      StockMapper.toCategory({ ...mocks.rawCategory, finance_category_id: null, parent_id: null })
        .parentId,
    ).toBeUndefined();
  });

  it('SHOULD map a location', () => {
    expect(StockMapper.toLocation(mocks.rawLocation)).toMatchObject({
      color: '#3B82F6',
      icon: 'fridge',
      name: 'Pantry',
      owner: 'FAMILY',
      parentId: 'kitchen',
      status: 'ARCHIVED',
    });
    expect(
      StockMapper.toLocation({ ...mocks.rawLocation, parent_id: null }).parentId,
    ).toBeUndefined();
  });
});

describe('spec 123 columns', () => {
  const day = new Date('2026-11-25T00:00:00.000Z');

  it('SHOULD map the stored forecast, converting decimals and keeping dates', () => {
    const result = StockMapper.toDomain({
      ...mocks.rawFull,
      forecast_computed_on: day,
      forecast_daily_rate: { toString: () => '0.571429' },
      forecast_empty_date: day,
      forecast_leftover_date: day,
      forecast_leftover_lot_id: 'lot',
      forecast_leftover_quantity: { toString: () => '1.000' },
      forecast_min_date: day,
      forecast_status: 'OK',
      forecast_waste_ratio_90d: { toString: () => '0.3333' },
      lots: [],
    } as never);

    expect(result.forecast).toEqual({
      computedOn: day,
      dailyRate: 0.571429,
      emptyDate: day,
      leftoverDate: day,
      leftoverLotId: 'lot',
      leftoverQuantity: 1,
      minDate: day,
      status: 'OK',
      wasteRatio90d: 0.3333,
    });
  });

  it('SHOULD leave the forecast undefined WHEN it was never computed', () => {
    expect(
      StockMapper.toDomain({ ...mocks.rawMinimal, forecast_status: null } as never).forecast,
    ).toBeUndefined();
  });

  it('SHOULD map the movement price and discard value', () => {
    const result = StockMapper.toMovement({
      ...mocks.rawMovement,
      currency: 'BRL',
      unit_price_cents: null,
      value_cents: 489,
      value_source: 'LOT',
    } as never);

    expect(result).toMatchObject({ currency: 'BRL', valueCents: 489, valueSource: 'LOT' });
    expect(result.unitPriceCents).toBeUndefined();
  });

  it('SHOULD map a ROUTINE movement with its task and mark, and leave them undefined WHEN null', () => {
    const linked = StockMapper.toMovement({
      ...mocks.rawMovement,
      reason: 'ROUTINE',
      routine_mark_id: 'mark-1',
      routine_task_id: 'task-1',
      type: 'CONSUME',
    } as never);
    const orphan = StockMapper.toMovement({
      ...mocks.rawMovement,
      reason: 'ROUTINE',
      routine_mark_id: null,
      routine_task_id: null,
      type: 'CONSUME',
    } as never);

    expect(linked).toMatchObject({
      reason: 'ROUTINE',
      routineMarkId: 'mark-1',
      routineTaskId: 'task-1',
    });
    expect(orphan.routineTaskId).toBeUndefined();
    expect(orphan.routineMarkId).toBeUndefined();
  });

  it('SHOULD map the lot price and the dismissed leftover', () => {
    const result = StockMapper.toLot({
      ...mocks.rawLot,
      currency: 'BRL',
      leftover_dismissed_at: day,
      leftover_dismissed_quantity: { toString: () => '2.000' },
      unit_price_cents: 250,
    } as never);

    expect(result).toMatchObject({
      currency: 'BRL',
      leftoverDismissedAt: day,
      leftoverDismissedQuantity: 2,
      unitPriceCents: 250,
    });
  });
});

describe('toBrand (spec 133)', () => {
  const raw = {
    archived_at: null,
    barcodes: [{ code: '7891000100103' }],
    created_at: new Date('2026-01-01T00:00:00.000Z'),
    description: 'Integral 1 L',
    estimated_unit_price_cents: 429,
    id: 'b1',
    is_default: false,
    item_id: 'item',
    name: 'Italac',
    notes: null,
    updated_at: new Date('2026-01-02T00:00:00.000Z'),
  } as never as Parameters<typeof StockMapper.toBrand>[0];

  it('SHOULD map the columns, the barcodes and the quantity of the brand lots', () => {
    const lots = [
      { brand_id: 'b1', quantity: { toString: () => '3' } },
      { brand_id: 'b1', quantity: { toString: () => '0.6' } },
      { brand_id: 'other', quantity: { toString: () => '9' } },
    ] as never as Parameters<typeof StockMapper.toBrand>[1];

    expect(StockMapper.toBrand(raw, lots)).toMatchObject({
      barcodes: ['7891000100103'],
      description: 'Integral 1 L',
      estimatedUnitPriceCents: 429,
      id: 'b1',
      quantity: 3.6,
    });
  });

  it('SHOULD leave the barcodes empty WHEN the list read did not load them', () => {
    expect(StockMapper.toBrand({ ...raw, barcodes: undefined })).toMatchObject({ barcodes: [] });
  });

  it('SHOULD attach the brands to the item entity', () => {
    const item = StockMapper.toDomain({ ...mocks.rawMinimal, brands: [raw], lots: [] });

    expect(item.brands.map((brand) => brand.id)).toEqual(['b1']);
  });
});
