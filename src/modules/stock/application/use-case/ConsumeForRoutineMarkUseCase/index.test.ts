import { NotFoundException, UnprocessableEntityException } from '@nestjs/common';

import { archivedOwners } from '@stock/application/mocks/stock.mocks';

import { base, captured, day, item, lot, mocks, run, setup, StockUnits } from './index.mocks';

function entry(itemId: string, quantity: number, linkUnit = StockUnits.KILOGRAM) {
  return { itemId, linkUnit, quantity };
}
function kilo(lots: ReturnType<typeof lot>[], id = 'item') {
  return item(lots, (fixture) => fixture.withId(id).withUnit(StockUnits.KILOGRAM));
}

describe('execute', () => {
  it('SHOULD take the quantity and answer what remains', async () => {
    run([kilo([lot('a', 1.2)])]);

    const { results } = await setup.execute({ ...base, items: [entry('item', 0.2)] });

    expect(captured.operations).toEqual([
      { itemId: 'item', lotId: 'a', newLotQuantity: 1, quantity: 0.2 },
    ]);
    expect(results).toEqual([
      {
        consumed: 0.2,
        description: expect.any(String),
        fromExpiredLot: false,
        itemId: 'item',
        outOfStock: false,
        remaining: 1,
        requested: 0.2,
        unit: StockUnits.KILOGRAM,
      },
    ]);
    expect(captured.input).toEqual(
      expect.objectContaining({
        gestureId: base.gestureId,
        itemIds: ['item'],
        routineMarkId: 'mark',
        routineTaskId: 'task',
        userId: 'user-id',
      }),
    );
  });

  it('SHOULD default the day to today in UTC WHEN none is given', async () => {
    run([kilo([lot('a', 1.2)])]);

    const { results } = await setup.execute({
      ...base,
      items: [entry('item', 0.2)],
      today: undefined,
    });

    expect(results[0]).toEqual(expect.objectContaining({ consumed: 0.2 }));
  });

  it('SHOULD take what exists and flag outOfStock WHEN the stock is short (AC 5)', async () => {
    run([item([lot('a', 20)], (fixture) => fixture.withUnit(StockUnits.LITER))]);

    const { results } = await setup.execute({
      ...base,
      items: [entry('item', 50, StockUnits.LITER)],
    });

    expect(results[0]).toEqual(
      expect.objectContaining({ consumed: 20, outOfStock: true, remaining: 0, requested: 50 }),
    );
  });

  it('SHOULD plan nothing and flag outOfStock WHEN the item has no stock', async () => {
    run([kilo([lot('a', 0)])]);

    const { results } = await setup.execute({ ...base, items: [entry('item', 1)] });

    expect(captured.operations).toEqual([]);
    expect(results[0]).toEqual(expect.objectContaining({ consumed: 0, outOfStock: true }));
  });

  it('SHOULD take valid lots first and flag the expired lot', async () => {
    run([
      kilo([
        lot('old', 5, { expirationDate: day('2026-10-01') }),
        lot('new', 1, { expirationDate: day('2027-06-01') }),
      ]),
    ]);

    const { results } = await setup.execute({ ...base, items: [entry('item', 2)] });

    expect(captured.operations?.map((step) => [step.lotId, step.quantity])).toEqual([
      ['new', 1],
      ['old', 1],
    ]);
    expect(results[0].fromExpiredLot).toBe(true);
  });

  it('SHOULD take from an all-expired item', async () => {
    run([kilo([lot('old', 5, { expirationDate: day('2026-10-01') })])]);

    const { results } = await setup.execute({ ...base, items: [entry('item', 1)] });

    expect(results[0]).toEqual(expect.objectContaining({ consumed: 1, fromExpiredLot: true }));
  });

  it('SHOULD pause the link WHEN the unit changed and write nothing for it', async () => {
    run([kilo([lot('a', 3)])]);

    const { results } = await setup.execute({
      ...base,
      items: [entry('item', 1, StockUnits.UNIT)],
    });

    expect(captured.operations).toEqual([]);
    expect(results[0]).toEqual(
      expect.objectContaining({ consumed: 0, remaining: 3, skipped: 'PAUSED' }),
    );
  });

  it('SHOULD mark an item that is gone as MISSING and still consume the others', async () => {
    run([kilo([lot('a', 3)], 'other')]);

    const { results } = await setup.execute({
      ...base,
      items: [entry('gone', 1), entry('other', 1)],
    });

    expect(results.map((result) => [result.itemId, result.skipped])).toEqual([
      ['gone', 'MISSING'],
      ['other', undefined],
    ]);
    expect(captured.operations).toHaveLength(1);
  });

  it('SHOULD keep milli precision', async () => {
    run([kilo([lot('a', 0.3)])]);

    const { results } = await setup.execute({ ...base, items: [entry('item', 0.1)] });

    expect(results[0].remaining).toBe(0.2);
  });

  it('SHOULD throw 404 WHEN the item is not readable (the transaction rolls back)', async () => {
    run([kilo([lot('a', 3)])]);

    await expect(
      setup.execute({ ...base, accessibleOwners: [], items: [entry('item', 1)] }),
    ).rejects.toThrow(NotFoundException);
  });

  it('SHOULD throw 422 WHEN the family is archived', async () => {
    run([
      item([lot('a', 3)], (fixture) =>
        fixture
          .withOwner('FAMILY' as never)
          .withOwnerId('family-id')
          .withUnit(StockUnits.KILOGRAM),
      ),
    ]);

    await expect(
      setup.execute({ ...base, accessibleOwners: archivedOwners, items: [entry('item', 1)] }),
    ).rejects.toThrow(UnprocessableEntityException);
    expect(mocks.stock.applyRoutineConsumption).toHaveBeenCalledTimes(1);
  });
});
