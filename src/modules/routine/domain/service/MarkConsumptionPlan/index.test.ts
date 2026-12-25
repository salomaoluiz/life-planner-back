import { RoutineErrorCode, RoutineMarkStatus, RoutineStockMode } from '@routine/domain/enum';

import { plan } from './index';

const LINKS = [
  { itemId: 'a', position: 0, quantity: 0.2, unit: 'kilogram' as const },
  { itemId: 'b', position: 1, quantity: 2, unit: 'unit' as const },
];
const base = {
  after: RoutineMarkStatus.DONE,
  before: null,
  existingGestureId: null,
  links: LINKS,
  newGestureId: () => 'gesture-1',
  stockMode: RoutineStockMode.AUTO,
};

describe('MarkConsumptionPlan', () => {
  it.each([
    ['none -> DONE', null],
    ['SKIPPED -> DONE', RoutineMarkStatus.SKIPPED],
  ])('SHOULD consume every link on %s', (_name, before) => {
    expect(plan({ ...base, before })).toEqual({
      consumes: [
        { itemId: 'a', linkUnit: 'kilogram', quantity: 0.2 },
        { itemId: 'b', linkUnit: 'unit', quantity: 2 },
      ],
      gestureId: 'gesture-1',
      revertGestureId: null,
      skipped: [],
    });
  });

  it('SHOULD do nothing on DONE -> DONE and keep the gesture', () => {
    expect(plan({ ...base, before: RoutineMarkStatus.DONE, existingGestureId: 'old' })).toEqual({
      consumes: [],
      gestureId: undefined,
      revertGestureId: null,
      skipped: [],
    });
  });

  it('SHOULD revert the stored gesture on DONE -> SKIPPED', () => {
    expect(
      plan({
        ...base,
        after: RoutineMarkStatus.SKIPPED,
        before: RoutineMarkStatus.DONE,
        existingGestureId: 'old',
      }),
    ).toEqual({ consumes: [], gestureId: null, revertGestureId: 'old', skipped: [] });
  });

  it.each([
    ['none -> SKIPPED', null],
    ['SKIPPED -> SKIPPED', RoutineMarkStatus.SKIPPED],
  ])('SHOULD do nothing on %s', (_name, before) => {
    const result = plan({ ...base, after: RoutineMarkStatus.SKIPPED, before });

    expect(result.consumes).toEqual([]);
    expect(result.gestureId).toBeUndefined();
    expect(result.revertGestureId).toBeNull();
  });

  it('SHOULD apply an override and a user skip', () => {
    const result = plan({
      ...base,
      consumption: [
        { itemId: 'a', quantity: '0.030' },
        { itemId: 'b', skip: true },
      ],
      stockMode: RoutineStockMode.ASK,
    });

    expect(result.consumes).toEqual([{ itemId: 'a', linkUnit: 'kilogram', quantity: 0.03 }]);
    expect(result.skipped).toEqual([{ itemId: 'b', reason: 'USER' }]);
  });

  it('SHOULD store no gesture when every item is skipped', () => {
    const result = plan({
      ...base,
      consumption: [
        { itemId: 'a', skip: true },
        { itemId: 'b', skip: true },
      ],
    });

    expect(result.gestureId).toBeUndefined();
    expect(result.consumes).toEqual([]);
  });

  it('SHOULD refuse an item that is not linked', () => {
    expect(() => plan({ ...base, consumption: [{ itemId: 'zzz' }] })).toThrow(
      expect.objectContaining({ code: RoutineErrorCode.CONSUMPTION_ITEM_NOT_LINKED }),
    );
  });

  it('SHOULD refuse an invalid override quantity', () => {
    expect(() => plan({ ...base, consumption: [{ itemId: 'b', quantity: 1.5 }] })).toThrow(
      expect.objectContaining({ code: RoutineErrorCode.STOCK_QUANTITY_INVALID }),
    );
  });

  it('SHOULD accept a body on an AUTO task', () => {
    expect(
      plan({ ...base, consumption: [{ itemId: 'a', quantity: 0.5 }] }).consumes[0].quantity,
    ).toBe(0.5);
  });
});
