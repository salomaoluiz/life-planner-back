import { NotFoundException, UnprocessableEntityException } from '@nestjs/common';

import { archivedOwners } from '@stock/application/mocks/stock.mocks';

import { gestureId, item, mocks, setup, StockUnits } from './index.mocks';

describe('execute', () => {
  it('SHOULD sum the restored quantities per item with its label', async () => {
    const stored = item([], (fixture) => fixture.withId('item').withUnit(StockUnits.KILOGRAM));

    mocks.stock.revertRoutineGesture.mockResolvedValue({
      items: [stored],
      restored: [
        { itemId: 'item', lotId: 'a', quantity: 0.1 },
        { itemId: 'item', lotId: 'b', quantity: 0.2 },
      ],
    });

    const result = await setup.execute({ accessibleOwners: mocks.accessibleOwners, gestureId });

    expect(result).toEqual({
      restored: [
        {
          description: stored.description,
          itemId: 'item',
          quantity: 0.3,
          unit: StockUnits.KILOGRAM,
        },
      ],
    });
    expect(mocks.stock.revertRoutineGesture).toHaveBeenCalledWith(gestureId, expect.any(Function));
  });

  it('SHOULD answer nothing restored WHEN the gesture has no movement (idempotent)', async () => {
    mocks.stock.revertRoutineGesture.mockResolvedValue({ items: [], restored: [] });

    expect(await setup.execute({ accessibleOwners: mocks.accessibleOwners, gestureId })).toEqual({
      restored: [],
    });
  });

  it('SHOULD skip a restored line WHEN its item is not in the answer', async () => {
    mocks.stock.revertRoutineGesture.mockResolvedValue({
      items: [],
      restored: [{ itemId: 'gone', lotId: 'a', quantity: 0.1 }],
    });

    expect(await setup.execute({ accessibleOwners: mocks.accessibleOwners, gestureId })).toEqual({
      restored: [],
    });
  });

  it('SHOULD guard the owner access (404) and an archived family (422) inside the repository call', async () => {
    const stored = item([]);
    function guardOf() {
      return mocks.stock.revertRoutineGesture.mock.calls[0][1] as (items: unknown[]) => void;
    }

    await setup.execute({ accessibleOwners: [], gestureId });
    expect(() => guardOf()([stored])).toThrow(NotFoundException);

    mocks.stock.revertRoutineGesture.mockClear();
    await setup.execute({ accessibleOwners: archivedOwners, gestureId });

    const family = item([], (fixture) =>
      fixture.withOwner('FAMILY' as never).withOwnerId('family-id'),
    );

    expect(() => guardOf()([family])).toThrow(UnprocessableEntityException);
    expect(() => guardOf()([stored])).not.toThrow();
  });
});
