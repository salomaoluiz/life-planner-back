import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { StockUnits } from '@stock/domain/entity/StockEntity';

import { mocks, setup, spies } from './index.mocks';

const owner = { owner: OwnerType.USER, ownerId: 'user' };

it('SHOULD translate create params to columns (first lot included) AND map the result', async () => {
  const result = await setup.create({
    brand: { barcode: '7891000100103', estimatedUnitPriceCents: 429, name: 'Italac' },
    description: 'Rice',
    firstLot: { expirationDate: new Date('2026-12-01'), quantity: 2 },
    minQuantity: 1,
    owner: OwnerType.USER,
    ownerId: 'user',
    stockOnly: false,
    unit: StockUnits.KILOGRAM,
    userId: 'u',
    warnDaysClosed: 7,
    warnDaysOpened: 1,
  });

  expect(mocks.datasource.create).toHaveBeenCalledWith(
    expect.objectContaining({
      brand: expect.objectContaining({
        barcode: '7891000100103',
        estimated_unit_price_cents: 429,
        name: 'Italac',
      }),
      description: 'Rice',
      first_lot: expect.objectContaining({ expiration_date: new Date('2026-12-01'), quantity: 2 }),
      min_quantity: 1,
      owner_id: 'user',
      user_id: 'u',
    }),
  );
  expect(result).toBe(mocks.entity);
});

it('SHOULD create without a first lot', async () => {
  await setup.create({
    brand: { isDefault: true, name: 'Sem marca' },
    description: 'Rice',
    owner: OwnerType.USER,
    ownerId: 'user',
    stockOnly: true,
    unit: StockUnits.UNIT,
    userId: 'u',
    warnDaysClosed: 7,
    warnDaysOpened: 1,
  });

  expect(mocks.datasource.create.mock.calls[0][0].first_lot).toBeUndefined();
});

it('SHOULD delegate delete, deleteByOwner and existsByOwner', async () => {
  mocks.datasource.deleteByOwner.mockResolvedValue(4);
  mocks.datasource.exists.mockResolvedValue(true);

  await setup.delete('x');
  expect(mocks.datasource.delete).toHaveBeenCalledWith('x');
  expect(await setup.deleteByOwner(owner)).toBe(4);
  expect(mocks.datasource.deleteByOwner).toHaveBeenCalledWith({ owner: 'USER', owner_id: 'user' });
  expect(await setup.existsByOwner(owner)).toBe(true);
});

it('SHOULD map findById, returning undefined WHEN missing', async () => {
  expect(await setup.findById('x')).toBe(mocks.entity);

  mocks.datasource.findById.mockResolvedValue(null);
  expect(await setup.findById('x')).toBeUndefined();
});

it('SHOULD map findByOwners AND translate the filter', async () => {
  expect(await setup.findByOwners([owner], { categoryIds: ['c'], locationIds: ['l'] })).toEqual([
    mocks.entity,
  ]);
  expect(mocks.datasource.findByOwners).toHaveBeenCalledWith([owner], {
    category_ids: ['c'],
    location_ids: ['l'],
  });

  await setup.findByOwners([owner]);
  expect(mocks.datasource.findByOwners).toHaveBeenLastCalledWith([owner], undefined);
});

it('SHOULD map the movements page', async () => {
  const cursor = { createdAt: new Date(), id: 'x' };

  expect(await setup.findMovements('item', 31, cursor)).toEqual([{ id: 'movement' }]);
  expect(mocks.datasource.findMovements).toHaveBeenCalledWith('item', 31, cursor);
});

it('SHOULD translate update params to columns', async () => {
  await setup.update({
    categoryId: null,
    id: 'x',
    openedShelfLifeDays: 5,
    stockOnly: true,
    warnDaysClosed: 3,
  });

  expect(mocks.datasource.update).toHaveBeenCalledWith(
    expect.objectContaining({
      category_id: null,
      id: 'x',
      opened_shelf_life_days: 5,
      stock_only: true,
      warn_days_closed: 3,
    }),
  );
});

describe('applyMovement', () => {
  it('SHOULD return undefined WHEN the item is gone', async () => {
    mocks.datasource.applyMovement.mockResolvedValue(null);

    expect(await setup.applyMovement('item', 'user', () => [])).toBeUndefined();
  });

  it('SHOULD translate the plan of the domain to columns inside the lock AND map the result', async () => {
    mocks.datasource.applyMovement.mockImplementation(async (_id, _user, planner) => {
      const operations = planner({ id: 'item' }, [{ id: 'lot' }]);

      expect(operations).toEqual([
        {
          lot: {
            create: {
              expiration_date: new Date('2026-12-01'),
              opened_at: undefined,
              purchase_date: undefined,
              quantity: 1,
            },
          },
          movement: { quantity: 1, type: 'ENTRY' },
          update: undefined,
        },
        {
          lot: { id: 'lot' },
          movement: undefined,
          update: { opened_at: new Date('2026-11-10'), quantity: 2 },
        },
      ]);

      return { item: rawItemWithLots, movements: [{ id: 'm' }] };
    });
    const rawItemWithLots = { id: 'item', lots: [] };
    const planner = jest.fn().mockReturnValue([
      {
        lot: { create: { expirationDate: new Date('2026-12-01'), quantity: 1 } },
        movement: { quantity: 1, type: 'ENTRY' },
      },
      { lot: { id: 'lot' }, update: { openedAt: new Date('2026-11-10'), quantity: 2 } },
    ]);

    const result = await setup.applyMovement('item', 'user', planner);

    expect(spies.toDomain).toHaveBeenCalledWith({ id: 'item', lots: [{ id: 'lot' }] });
    expect(result).toEqual({ item: mocks.entity, movements: [{ id: 'movement' }] });
  });
});

describe('spec 117', () => {
  it('SHOULD pass the key and gesture of a movement to the datasource and return `replayed`', async () => {
    mocks.datasource.applyMovement.mockResolvedValue({
      item: mocks.raw,
      movements: [],
      replayed: true,
    });

    const result = await setup.applyMovement('item', 'user', () => [], {
      clientId: 'key',
      gestureId: 'g',
    });

    expect(mocks.datasource.applyMovement).toHaveBeenCalledWith(
      'item',
      'user',
      expect.any(Function),
      {
        client_id: 'key',
        gesture_id: 'g',
      },
    );
    expect(result?.replayed).toBe(true);
  });

  it('SHOULD translate a gesture plan to columns and map the item', async () => {
    mocks.datasource.applyGestureChange.mockImplementation(async (_g, _u, planner) => {
      planner({
        foreign_lot_ids: ['a'],
        item: mocks.raw,
        later_lot_ids: [],
        lots: [],
        movements: [{ id: 'm' }],
      });

      return mocks.raw;
    });

    const planner = jest.fn().mockReturnValue({
      create: [{ lot: { create: { expirationDate: new Date('2026-12-05'), quantity: 2 } } }],
      deleteLotIds: ['gone'],
      lotUpdates: [{ id: 'a', quantity: 1 }],
    });
    const result = await setup.applyGestureChange('g', 'user', planner);

    expect(planner).toHaveBeenCalledWith(
      expect.objectContaining({ foreignLotIds: ['a'], laterLotIds: [] }),
    );
    expect(result?.item).toBe(mocks.entity);
  });

  it('SHOULD answer undefined WHEN the gesture is not found', async () => {
    mocks.datasource.applyGestureChange.mockResolvedValue(null);

    expect(await setup.applyGestureChange('g', 'user', jest.fn())).toBeUndefined();
  });

  it('SHOULD keep the order of the ids and skip unknown ones in findByIds, and pass frequent through', async () => {
    mocks.datasource.findByIds.mockResolvedValue([{ id: 'b' }, { id: 'a' }]);
    mocks.datasource.findFrequentItemIds.mockResolvedValue(['a']);

    await setup.findByIds(['a', 'x', 'b']);

    expect(spies.toDomain.mock.calls.map((call) => (call[0] as { id: string }).id)).toEqual([
      'a',
      'b',
    ]);
    expect(await setup.findFrequentItemIds([owner], new Date(), 5)).toEqual(['a']);
  });
  it('SHOULD map a snapshot with the summed lot quantity AND the optional fields undefined WHEN null (spec 186)', async () => {
    mocks.datasource.findSnapshots.mockResolvedValue([
      {
        description: 'Coffee',
        forecast_empty_date: null,
        forecast_status: null,
        id: 'a',
        lots: [
          { quantity: { toString: () => '0.100' } },
          { quantity: { toString: () => '0.200' } },
        ],
        min_quantity: null,
        owner: 'USER',
        owner_id: 'u1',
        unit: 'kilogram',
      },
    ]);

    expect(await setup.findSnapshots(['a'], [owner])).toEqual([
      {
        description: 'Coffee',
        forecastEmptyDate: undefined,
        forecastStatus: undefined,
        id: 'a',
        minQuantity: undefined,
        owner: 'USER',
        ownerId: 'u1',
        quantity: 0.3,
        unit: 'kilogram',
      },
    ]);
  });
});

describe('findExpiringLots (spec 124)', () => {
  const row = {
    description: 'Iogurte',
    expiration_date: new Date('2026-11-25T00:00:00.000Z'),
    item_id: 'item-1',
    location: 'Geladeira',
    lot_id: 'lot-1',
    opened_at: null,
    opened_shelf_life_days: null,
    owner: 'USER',
    owner_id: 'user-1',
    quantity: 2,
    unit: 'unit',
    warn_days_closed: 7,
    warn_days_opened: 1,
  };

  it('SHOULD derive the effective expiration AND the days left from the row', async () => {
    mocks.datasource.findExpiringLots.mockResolvedValue([row]);

    expect(await setup.findExpiringLots([owner], '2026-11-23')).toEqual([
      expect.objectContaining({
        daysLeft: 2,
        expiresOn: '2026-11-25',
        lotId: 'lot-1',
        opened: false,
      }),
    ]);
  });

  it('SHOULD use the opening date plus the shelf life WHEN it comes first, AND report expired lots as negative', async () => {
    mocks.datasource.findExpiringLots.mockResolvedValue([
      { ...row, opened_at: new Date('2026-11-20T00:00:00.000Z'), opened_shelf_life_days: 1 },
    ]);

    expect(await setup.findExpiringLots([owner], '2026-11-23')).toEqual([
      expect.objectContaining({ daysLeft: -2, expiresOn: '2026-11-21', opened: true }),
    ]);
  });
});

const rawLotItem = {
  id: 'item',
  lots: [{ id: 'lot', item_id: 'item', quantity: { toString: () => '2' } }],
};

describe('routine consumption (spec 186)', () => {
  it('SHOULD translate the planner and the operations to columns AND map the items', async () => {
    mocks.datasource.applyRoutineConsumption.mockImplementation(async (params) => {
      expect(params.planner([rawLotItem])).toEqual([
        { item_id: 'item', lot_id: 'lot', new_lot_quantity: 1, quantity: 1 },
      ]);

      return [rawLotItem];
    });

    const planner = jest
      .fn()
      .mockReturnValue([{ itemId: 'item', lotId: 'lot', newLotQuantity: 1, quantity: 1 }]);
    const result = await setup.applyRoutineConsumption({
      gestureId: 'g',
      itemIds: ['item'],
      planner,
      routineMarkId: 'mark',
      routineTaskId: 'task',
      userId: 'user',
    });

    expect(mocks.datasource.applyRoutineConsumption).toHaveBeenCalledWith(
      expect.objectContaining({
        gesture_id: 'g',
        item_ids: ['item'],
        routine_mark_id: 'mark',
        routine_task_id: 'task',
        user_id: 'user',
      }),
    );
    expect(planner).toHaveBeenCalledWith([mocks.entity]);
    expect(result).toEqual({ items: [mocks.entity] });
  });

  it('SHOULD run the guard, put the quantities back and report what was restored', async () => {
    mocks.datasource.revertRoutineGesture.mockImplementation(async (_gesture, planner) => {
      const updates = planner({
        items: [rawLotItem],
        movements: [{ item_id: 'item', lot_id: 'lot', quantity: -1 }],
      });

      expect(updates).toEqual([{ id: 'lot', quantity: 3 }]);

      return { items: [rawLotItem], movements: [] };
    });

    const guard = jest.fn();
    const result = await setup.revertRoutineGesture('g', guard);

    expect(guard).toHaveBeenCalledWith([mocks.entity]);
    expect(result).toEqual({
      items: [mocks.entity],
      restored: [{ itemId: 'item', lotId: 'lot', quantity: 1 }],
    });
  });
});

describe('findRoutineConsumptionValues (spec 187)', () => {
  it('SHOULD turn the bigint sums into numbers and give a group without value 0 BRL', async () => {
    mocks.datasource.findRoutineConsumptionValues.mockResolvedValue([
      { currency: 'USD', month: '2026-12', no_value_count: BigInt(0), value_cents: BigInt(100) },
      { currency: null, month: '2026-12', no_value_count: BigInt(2), value_cents: null },
    ]);

    const params = { from: '2026-12-01', taskIds: ['t'], timeZone: 'UTC', to: '2026-12-31' };

    await expect(setup.findRoutineConsumptionValues(params)).resolves.toEqual([
      { currency: 'USD', month: '2026-12', noValueCount: 0, valueCents: 100 },
      { currency: 'BRL', month: '2026-12', noValueCount: 2, valueCents: 0 },
    ]);
    expect(mocks.datasource.findRoutineConsumptionValues).toHaveBeenCalledWith(params);
  });
});
